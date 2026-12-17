import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { lineConfigSchema, stitchingSummary } from "@/modules/cart/config";
import { addressSchema, MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
import { refundCode } from "@/modules/finance/rules";
import { orderLabel } from "@/modules/checkout/service";
import { stageOf, type ShippingStatus } from "@/modules/fulfilment/rules";
import { advanceOrder } from "@/modules/fulfilment/service";
import { lastEligibleDay, requestCode } from "@/modules/returns/rules";
import { getReturnPhoto } from "@/modules/returns/evidence";
import { paymentsFor } from "./finance";
import { reviewAge } from "./review-age";
import { grants } from "./staff";
import { orderNumberFrom, ticketCode } from "./rules";

// Orders and returns as Human Support sees them (PRD-06 J07). Read only: nothing
// here edits a customer, ships, or moves stock.

const VIEW = "order.all.view";
const PAGE_SIZE = 20;
export const ORDER_STATUSES = ["", "PLACED", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const RETURN_VIEWS = ["review", "all"] as const;

const page = z.coerce.number().int().min(1).max(10_000).catch(1);
const orderFilter = z.object({ search: z.string().trim().max(80).catch(""), status: z.enum(ORDER_STATUSES).catch(""), page });
const returnFilter = z.object({ view: z.enum(RETURN_VIEWS).catch("review"), page });

const IST = "Asia/Kolkata";
const when = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);
const day = (d: Date, timeZone = IST) => new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(d);

async function viewer(actorId: string) {
  await assertPermission(actorId, VIEW);
  return grants(actorId);
}

/** All orders, newest first. */
export async function listStaffOrders(actorId: string, raw: unknown) {
  const may = await viewer(actorId);
  const filter = orderFilter.parse(raw);
  const details = may.has("customer.detail.view");
  const where: Prisma.OrderWhereInput = {};
  if (filter.status) where.status = filter.status;
  if (filter.search) {
    const number = orderNumberFrom(filter.search);
    const has = { contains: filter.search, mode: "insensitive" as const };
    if (number !== null) where.orderNumber = number;
    else if (details) where.customer = { OR: [{ name: has }, { email: has }] };
    else where.id = { in: [] };
  }
  const db = getDb();
  const [total, rows] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: [{ confirmedAt: "desc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, orderNumber: true, status: true, confirmedAt: true, totalPaise: true, promisedDate: true,
        customer: { select: { name: true } },
        events: { where: { type: "PACKING_STARTED" }, select: { id: true } },
        items: { select: { productName: true, productionJob: { select: { state: true } } } },
      },
    }),
  ]);
  return {
    filter,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((o) => ({
      id: o.id,
      number: orderLabel(o.orderNumber),
      customer: details ? o.customer.name : "Customer",
      items: o.items.length === 1 ? o.items[0].productName : `${o.items[0]?.productName ?? ""} and ${o.items.length - 1} more`,
      stage: stageOf({ status: o.status as ShippingStatus, packingStarted: o.events.length > 0, jobs: o.items.flatMap((i) => (i.productionJob ? [i.productionJob.state] : [])) }),
      totalPaise: Number(o.totalPaise),
      placedLabel: day(o.confirmedAt),
      etaLabel: day(o.promisedDate, "UTC"),
    })),
  };
}

const itemConfig = lineConfigSchema.extend({ measurements: z.record(z.string(), z.number()).nullable().optional() });
const itemProduct = z.object({ colour: z.string(), size: z.string() });

/** One order with everything needed to answer a question about it. Null if there is no such order. */
export async function getStaffOrder(actorId: string, orderId: string, now: Date = new Date()) {
  const may = await viewer(actorId);
  if (!z.uuid().safeParse(orderId).success) return null;
  // Bring the automatic shipping steps up to date, as a customer's own visit would.
  await advanceOrder(orderId, now);
  const o = await getDb().order.findUnique({
    where: { id: orderId },
    include: {
      customer: { select: { name: true, email: true } },
      items: {
        orderBy: { lineNumber: "asc" },
        include: {
          productionJob: { select: { state: true, dueDate: true, readyAt: true } },
          returnRequests: { include: { evidence: { select: { id: true, fileName: true } }, exchangeLinks: { select: { replacementOrder: { select: { id: true, orderNumber: true } } } } } },
        },
      },
      events: { orderBy: { occurredAt: "asc" }, select: { id: true, type: true, actorKind: true, occurredAt: true } },
      invoice: { select: { invoiceNumber: true } },
      refundRequests: { orderBy: { createdAt: "asc" }, select: { id: true, status: true, amountPaise: true, reason: true } },
      tickets: { orderBy: { createdAt: "desc" }, select: { id: true, ticketNumber: true, subject: true, status: true } },
      exchangeLinks: { take: 1, select: { originalOrderItem: { select: { order: { select: { id: true, orderNumber: true } } } } } },
    },
  });
  if (!o) return null;

  const details = may.has("customer.detail.view");
  const address = z.object({ delivery: addressSchema }).safeParse(o.addressSnapshot);
  const gst = z.object({ gstBps: z.number() }).safeParse(o.policySnapshot);
  const delivered = o.events.find((e) => e.type === "DELIVERED")?.occurredAt ?? null;
  const original = o.exchangeLinks[0]?.originalOrderItem.order;

  return {
    id: o.id,
    number: orderLabel(o.orderNumber),
    stage: stageOf({ status: o.status as ShippingStatus, packingStarted: o.events.some((e) => e.type === "PACKING_STARTED"), jobs: o.items.flatMap((i) => (i.productionJob ? [i.productionJob.state] : [])) }),
    placedLabel: when(o.confirmedAt),
    etaLabel: day(o.promisedDate, "UTC"),
    deliveredLabel: delivered ? when(delivered) : null,
    returnUntilLabel: delivered ? day(lastEligibleDay(delivered)) : null,
    gstPercent: gst.success ? gst.data.gstBps / 100 : null,
    totalPaise: Number(o.totalPaise),
    invoiceNumber: o.invoice?.invoiceNumber ?? null,
    replacementFor: original ? { id: original.id, number: orderLabel(original.orderNumber) } : null,
    customer: details ? o.customer : null,
    delivery: details && address.success ? address.data.delivery : null,
    items: o.items.map((i) => {
      const config = itemConfig.safeParse(i.configSnapshot);
      const product = itemProduct.safeParse(i.productSnapshot);
      const measured = config.success ? config.data.measurements : null;
      return {
        id: i.id,
        name: i.productName,
        maker: i.weaverName,
        quantity: i.quantity,
        cancelledQuantity: i.cancelledQuantity,
        customised: i.customised,
        paidPaise: Number(i.paidPaise),
        creditPaise: Number(i.exchangeCreditPaise),
        details: [product.success ? product.data.colour : "", product.success ? product.data.size : "", config.success ? stitchingSummary(config.data.stitching) : "", config.success ? (config.data.customColour ?? "") : ""].filter(Boolean),
        measurements: details && measured ? MEASUREMENT_FIELDS.filter((f) => f.key in measured).map((f) => `${f.key} ${measured[f.key] / 4}″`) : [],
        job: i.productionJob ? { ready: i.productionJob.state === "READY", dueLabel: day(i.productionJob.dueDate, "UTC"), readyLabel: i.productionJob.readyAt ? when(i.productionJob.readyAt) : null } : null,
        returns: i.returnRequests.map((r) => ({
          id: r.id,
          code: requestCode(r.id),
          remedy: r.remedy,
          reason: r.reason,
          note: r.note,
          status: r.status,
          awaitingReview: r.status === "REQUESTED" && !r.nextDueAt,
          waiting: r.status === "REQUESTED" && !r.nextDueAt ? reviewAge(r.createdAt) : null,
          askedLabel: when(r.createdAt),
          photos: r.evidence,
          replacement: r.exchangeLinks[0]?.replacementOrder ? { id: r.exchangeLinks[0].replacementOrder.id, number: orderLabel(r.exchangeLinks[0].replacementOrder.orderNumber) } : null,
        })),
      };
    }),
    events: o.events.map((e) => ({ id: e.id, type: e.type, by: e.actorKind, atLabel: when(e.occurredAt) })),
    payments: (await paymentsFor(getDb(), o.id)).attempts,
    refunds: o.refundRequests.map((r) => ({ id: r.id, status: r.status, amountPaise: Number(r.amountPaise), reason: r.reason })),
    tickets: may.has("support.escalation.handle") ? o.tickets.map((t) => ({ id: t.id, code: ticketCode(t.ticketNumber), subject: t.subject, status: t.status })) : [],
  };
}
export type StaffOrder = NonNullable<Awaited<ReturnType<typeof getStaffOrder>>>;

/** Return and exchange requests, those waiting for a person first, then the oldest. */
export async function listStaffReturns(actorId: string, raw: unknown) {
  const may = await viewer(actorId);
  const filter = returnFilter.parse(raw);
  const waiting: Prisma.ReturnRequestWhereInput = { status: "REQUESTED", nextDueAt: null };
  const where = filter.view === "review" ? waiting : {};
  const db = getDb();
  const [total, awaiting, rows] = await Promise.all([
    db.returnRequest.count({ where }),
    db.returnRequest.count({ where: waiting }),
    db.returnRequest.findMany({
      where,
      orderBy: filter.view === "review" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, remedy: true, reason: true, status: true, nextDueAt: true, createdAt: true,
        orderItem: { select: { productName: true, orderId: true, order: { select: { orderNumber: true, customer: { select: { name: true } } } } } },
      },
    }),
  ]);
  return {
    filter,
    total,
    awaiting,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((r) => ({
      id: r.id,
      code: requestCode(r.id),
      orderId: r.orderItem.orderId,
      order: orderLabel(r.orderItem.order.orderNumber),
      customer: may.has("customer.detail.view") ? r.orderItem.order.customer.name : "Customer",
      item: r.orderItem.productName,
      remedy: r.remedy,
      reason: r.reason,
      status: r.status,
      awaitingReview: r.status === "REQUESTED" && !r.nextDueAt,
      waiting: r.status === "REQUESTED" && !r.nextDueAt ? reviewAge(r.createdAt) : null,
      askedLabel: when(r.createdAt),
    })),
  };
}

export const REFUND_STATUSES = ["", "REQUESTED", "PENDING_REVIEW", "PROCESSING", "COMPLETED", "DECLINED"] as const;
const refundFilter = z.object({ status: z.enum(REFUND_STATUSES).catch(""), page });

/** Every refund request and where it stands with Finance. Read only. */
export async function listStaffRefunds(actorId: string, raw: unknown) {
  const may = await viewer(actorId);
  const filter = refundFilter.parse(raw);
  const where: Prisma.RefundRequestWhereInput = filter.status ? { status: filter.status } : {};
  const db = getDb();
  const [total, rows] = await Promise.all([
    db.refundRequest.count({ where }),
    db.refundRequest.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, status: true, amountPaise: true, reason: true, supportReference: true, createdAt: true, orderId: true, order: { select: { orderNumber: true, customer: { select: { name: true } } } }, lines: { select: { orderItem: { select: { productName: true } } } }, attempts: { where: { outcome: "SUCCESS" }, select: { reference: true } } },
    }),
  ]);
  return {
    filter,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((r) => ({
      id: r.id,
      code: refundCode(r.id),
      items: r.lines.map((l) => l.orderItem.productName).join(", "),
      reference: r.attempts[0]?.reference ?? "",
      orderId: r.orderId,
      order: orderLabel(r.order.orderNumber),
      customer: may.has("customer.detail.view") ? r.order.customer.name : "Customer",
      requestedPaise: Number(r.amountPaise),
      // Money counts as returned only when Finance has completed it.
      confirmedPaise: r.status === "COMPLETED" ? Number(r.amountPaise) : null,
      status: r.status,
      reason: r.reason,
      ticket: r.supportReference ?? "",
      askedLabel: when(r.createdAt),
    })),
  };
}

/** One private return photo, for staff who may view orders. */
export async function readReturnPhoto(actorId: string, photoId: string) {
  await assertPermission(actorId, VIEW);
  if (!z.uuid().safeParse(photoId).success) return null;
  const photo = await getDb().returnEvidence.findUnique({ where: { id: photoId }, select: { objectKey: true, fileName: true, mimeType: true } });
  if (!photo) return null;
  return { fileName: photo.fileName, mimeType: photo.mimeType, bytes: await getReturnPhoto(photo.objectKey) };
}

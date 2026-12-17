import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { refundCode } from "@/modules/finance/rules";
import { lineConfigSchema, stitchingSummary } from "@/modules/cart/config";
import { passportRows, purchasedPassport, type PassportKey } from "@/modules/catalog/passport";
import { addressSchema, MEASUREMENT_FIELDS, PAYMENT_METHODS, type AddressData } from "@/modules/checkout/contracts";
import { orderLabel } from "@/modules/checkout/service";
import { mediaUrl } from "@/modules/content/media";
import { advanceOrder } from "@/modules/fulfilment/service";
import { cancelBlock, stageOf, type CancelBlock, type ShippingStatus, type Stage } from "@/modules/fulfilment/rules";
import { advanceReturnsFor } from "@/modules/returns/advance";
import { collectedPaise, withinWindow } from "@/modules/returns/rules";
import { thumbnailSrcSet } from "@/modules/storefront/picture";
import type { ListedOrder } from "./list";

const IST = "Asia/Kolkata";
const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: IST, ...opts }).format(d);
const dateLabel = (d: Date) => fmt(d, { day: "numeric", month: "long", year: "numeric" });
const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" });

export type RefundState = "REQUESTED" | "PENDING_REVIEW" | "PROCESSING" | "COMPLETED" | "DECLINED";

export type TrackedLine = {
  id: string;
  name: string;
  weaverName: string;
  weave: string;
  state: string;
  /** Colour, size, stitching and custom colour, as the shopper chose them. */
  details: string[];
  quantity: number;
  /** Saved with the order, in inches, in the order of the form. */
  measurements: { key: string; inches: string }[] | null;
  /** What the shopper actually paid for this line, after every deduction. */
  amountPaise: number;
  /** The price of the line before any deduction: the piece, stitching and custom colour. */
  listPaise: number;
  /** What was taken off the line, one entry per kind, so a line at ₹0 explains itself. */
  deductions: { kind: "offer" | "points" | "coupon"; paise: number }[];
  imageUrl: string | null;
  imageSrcSet?: string;
  customised: boolean;
  /** The craft passport as it was bought. */
  passport: [PassportKey, string][];
  cancelled: boolean;
  /** Null when the line can be cancelled now. */
  cancelBlock: CancelBlock | null;
  refund: { status: RefundState; amountPaise: number; code: string; reference: string } | null;
  /** What the returns page can do for this line: start a request, show the one that exists, or (after the window) send the shopper to support. */
  returnAction: "START" | "VIEW" | "EXPIRED" | null;
  /** A delivered line can be reviewed once: WRITE until it is, then VIEW. Null while it cannot be. */
  reviewAction: "WRITE" | "VIEW" | null;
  productSlug: string;
};

export type TrackedOrder = {
  id: string;
  number: string;
  stage: Stage;
  /** The stages to draw, in order, ending at the one reached. */
  steps: Stage[];
  placedLabel: string;
  etaLabel: string;
  deliveredLabel: string | null;
  isFinished: boolean;
  lines: TrackedLine[];
  /** All lines can be cancelled together. */
  canCancelAll: boolean;
  summary: {
    subtotalPaise: number;
    stitchingPaise: number;
    colourPaise: number;
    discountPaise: number;
    pointsPaise: number;
    couponPaise: number;
    offerName: string | null;
    totalPaise: number;
    taxPaise: number;
  };
  payment: { method: (typeof PAYMENT_METHODS)[number] } | null;
  /** The gifting choices made at checkout, as they were placed. */
  gift: { wrap: boolean; message: string | null; hidePrices: boolean };
  delivery: AddressData;
  invoiceNumber: string | null;
  /** The order this one replaces, when it is an exchange. */
  replacementFor: string | null;
};

export type OrderChoice = ListedOrder;

const snapshot = z.object({ delivery: addressSchema, billing: addressSchema.nullable() });
const offerNameOf = (policy: unknown): string | null => {
  const parsed = z.object({ benefits: z.object({ offer: z.object({ name: z.string() }).nullable() }) }).safeParse(policy);
  return parsed.success ? (parsed.data.benefits.offer?.name ?? null) : null;
};
const itemConfig = lineConfigSchema.extend({ measurements: z.record(z.string(), z.number()).nullable().optional() });
const itemProduct = z.object({ colour: z.string(), size: z.string(), imageKey: z.string().nullable() });

/** The shopper's orders, newest first, with the stage each has reached. */
export async function listOrders(customerId: string, now: Date = new Date()): Promise<OrderChoice[]> {
  const db = getDb();
  const due = await db.order.findMany({ where: { customerId, nextDueAt: { lte: now }, status: { in: ["PLACED", "PACKED", "SHIPPED"] } }, select: { id: true } });
  for (const { id } of due) await advanceOrder(id, now);
  await advanceReturnsFor(customerId, now);
  const rows = await db.order.findMany({
    where: { customerId },
    orderBy: [{ confirmedAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      orderNumber: true,
      status: true,
      confirmedAt: true,
      totalPaise: true,
      events: { where: { type: "PACKING_STARTED" }, select: { id: true } },
      items: { orderBy: { lineNumber: "asc" }, select: { productName: true, quantity: true, cancelledQuantity: true, productSnapshot: true, productionJob: { select: { state: true } } } },
    },
    take: 100,
  });
  return rows.map((o) => ({
    id: o.id,
    number: orderLabel(o.orderNumber),
    stage: stageOf({ status: o.status as ShippingStatus, packingStarted: o.events.length > 0, jobs: o.items.flatMap((i) => (i.productionJob ? [i.productionJob.state] : [])) }),
    placedOn: IST_DAY.format(o.confirmedAt),
    placedLabel: dateLabel(o.confirmedAt),
    itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
    totalPaise: Number(o.totalPaise),
    names: o.items.map((i) => i.productName),
    thumbs: o.items.slice(0, 3).flatMap((i) => {
      const product = itemProduct.safeParse(i.productSnapshot);
      return product.success && product.data.imageKey ? [{ url: mediaUrl(product.data.imageKey), name: i.productName }] : [];
    }),
  }));
}

/**
 * One order for tracking, only for the shopper who placed it. Reading it brings
 * that order's shipping steps up to date (and no other order's). Someone else's
 * order, or an invented ID, is simply not found.
 */
export async function getTracking(customerId: string, orderId: string, now: Date = new Date()): Promise<TrackedOrder | null> {
  if (!z.uuid().safeParse(orderId).success) return null;
  const db = getDb();
  if (!(await db.order.findFirst({ where: { id: orderId, customerId }, select: { id: true } }))) return null;
  await advanceOrder(orderId, now);
  await advanceReturnsFor(customerId, now);

  const order = await db.order.findFirst({
    where: { id: orderId, customerId },
    include: {
      items: { orderBy: { lineNumber: "asc" }, include: { product: { select: { slug: true } }, review: { select: { id: true } }, productionJob: { select: { state: true } }, returnRequests: { select: { id: true }, take: 1 }, refundLines: { orderBy: { refundRequest: { createdAt: "desc" } }, include: { refundRequest: { select: { id: true, status: true, attempts: { where: { outcome: "SUCCESS" }, select: { reference: true } } } } } } } },
      events: { where: { type: { in: ["PACKING_STARTED", "DELIVERED"] } }, select: { type: true, occurredAt: true } },
      invoice: { select: { invoiceNumber: true, taxPaise: true } },
      checkoutAttempt: { include: { payments: { where: { outcome: "SUCCESS" }, take: 1 } } },
      exchangeLinks: { select: { originalOrderItem: { select: { order: { select: { orderNumber: true } } } } }, take: 1 },
    },
  });
  const addresses = order ? snapshot.safeParse(order.addressSnapshot) : null;
  if (!order || !addresses?.success) return null;

  const packingStarted = order.events.some((e) => e.type === "PACKING_STARTED");
  const status = order.status as ShippingStatus;
  const jobs = order.items.flatMap((i) => (i.productionJob ? [i.productionJob.state] : []));
  const stage = stageOf({ status, packingStarted, jobs });
  const delivered = order.events.find((e) => e.type === "DELIVERED");
  const facts = { status, packingStarted, nextDueAt: order.nextDueAt };

  const lines: TrackedLine[] = order.items.map((item) => {
    const config = itemConfig.safeParse(item.configSnapshot);
    const measured = config.success ? config.data.measurements : null;
    const product = itemProduct.safeParse(item.productSnapshot);
    const refund = item.refundLines[0];
    const deductions = (
      [
        ["offer", item.discountPaise],
        ["points", item.pointsPaise],
        ["coupon", item.couponPaise],
      ] as const
    ).flatMap(([kind, paise]) => (paise > 0n ? [{ kind, paise: Number(paise) }] : []));
    return {
      id: item.id,
      name: item.productName,
      weaverName: item.weaverName,
      weave: item.weave,
      state: item.state,
      details: [product.success ? product.data.colour : "", product.success ? product.data.size : "", config.success ? stitchingSummary(config.data.stitching) : "", config.success ? (config.data.customColour ?? "") : ""].filter(Boolean),
      quantity: item.quantity,
      measurements: measured ? MEASUREMENT_FIELDS.filter((f) => f.key in measured).map((f) => ({ key: f.key, inches: (measured[f.key] / 4).toString() })) : null,
      amountPaise: Number(collectedPaise(item)),
      listPaise: Number(item.unitPricePaise) * item.quantity + Number(item.stitchingPaise) + Number(item.colourPaise),
      deductions,
      imageUrl: product.success && product.data.imageKey ? mediaUrl(product.data.imageKey) : null,
      imageSrcSet: product.success && product.data.imageKey ? thumbnailSrcSet(product.data.imageKey) : undefined,
      customised: item.customised,
      passport: passportRows(purchasedPassport(item.productSnapshot, item)),
      cancelled: item.cancelledQuantity >= item.quantity,
      cancelBlock: cancelBlock(facts, item, now),
      returnAction:
        item.returnRequests.length > 0
          ? "VIEW"
          : status === "DELIVERED" && item.cancelledQuantity < item.quantity
            ? delivered && !withinWindow(delivered.occurredAt, now)
              ? "EXPIRED"
              : "START"
            : null,
      // Only a delivered line that was not cancelled can be reviewed, and only once.
      reviewAction: item.review ? "VIEW" : status === "DELIVERED" && item.cancelledQuantity < item.quantity ? "WRITE" : null,
      productSlug: item.product.slug,
      refund: refund ? { status: refund.refundRequest.status as RefundState, amountPaise: Number(refund.moneyPaise), code: refundCode(refund.refundRequest.id), reference: refund.refundRequest.attempts[0]?.reference ?? "" } : null,
    };
  });

  const made = jobs.length > 0;
  const steps: Stage[] = ["PLACED", ...(made ? (["BEING_MADE"] as const) : []), ...(stage === "READY" ? (["READY"] as const) : []), "PACKING", "PACKED", "SHIPPED", "DELIVERED"];
  const paid = order.checkoutAttempt.payments[0];

  return {
    id: order.id,
    number: orderLabel(order.orderNumber),
    stage,
    steps,
    placedLabel: dateLabel(order.confirmedAt),
    etaLabel: fmt(order.promisedDate, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    deliveredLabel: delivered ? dateLabel(delivered.occurredAt) : null,
    isFinished: stage === "DELIVERED" || stage === "CANCELLED",
    lines,
    canCancelAll: lines.length > 1 && lines.every((l) => l.cancelBlock === null),
    summary: {
      subtotalPaise: order.items.reduce((s, i) => s + Number(i.unitPricePaise) * i.quantity, 0),
      stitchingPaise: order.items.reduce((s, i) => s + Number(i.stitchingPaise), 0),
      colourPaise: order.items.reduce((s, i) => s + Number(i.colourPaise), 0),
      discountPaise: order.items.reduce((s, i) => s + Number(i.discountPaise), 0),
      pointsPaise: order.items.reduce((s, i) => s + Number(i.pointsPaise), 0),
      couponPaise: order.items.reduce((s, i) => s + Number(i.couponPaise), 0),
      offerName: offerNameOf(order.policySnapshot),
      totalPaise: Number(order.totalPaise),
      taxPaise: Number(order.invoice?.taxPaise ?? 0),
    },
    payment: paid ? { method: paid.method } : null,
    gift: { wrap: order.giftWrap, message: order.giftMessage, hidePrices: order.hidePrices },
    delivery: addresses.data.delivery,
    invoiceNumber: order.invoice?.invoiceNumber ?? null,
    replacementFor: order.exchangeLinks[0] ? orderLabel(order.exchangeLinks[0].originalOrderItem.order.orderNumber) : null,
  };
}

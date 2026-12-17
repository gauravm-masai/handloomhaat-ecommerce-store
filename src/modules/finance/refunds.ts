import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { orderLabel } from "@/modules/checkout/service";
import { getReturnPhoto } from "@/modules/returns/evidence";
import { collectedPaise, requestCode } from "@/modules/returns/rules";
import { paymentsFor } from "@/modules/support/finance";
import { orderNumberFrom } from "@/modules/support/rules";
import { when } from "./format";
import { prepareWaitingRefund, prepareWaitingRefunds, unitsOf } from "./prepare";
import { balance, payoutReference, refundCode, refundIdStart, type Claim } from "./rules";
import { sumUnits } from "./shares";

// The refund requests the Human Finance Manager works from (PRD-07 J04, J05).
// Reading only: decisions are in decide.ts. Opening a page first lets the
// AI Finance Agent prepare anything still waiting.

const VIEW = "refund.process";
const PAGE_SIZE = 20;
export const REFUND_STATUSES = ["REQUESTED", "PENDING_REVIEW", "PROCESSING", "COMPLETED", "DECLINED"] as const;

const filterInput = z.object({
  search: z.string().trim().max(80).catch(""),
  status: z.enum(["", ...REFUND_STATUSES]).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

/** What the search box matches: refund, ticket, order or payment reference, or the customer's name. */
async function searchWhere(search: string): Promise<Prisma.RefundRequestWhereInput> {
  if (!search) return {};
  const has = { contains: search, mode: "insensitive" as const };
  const paid = { checkoutAttempt: { payments: { some: { reference: has } } } };
  const any: Prisma.RefundRequestWhereInput[] = [
    { supportReference: has },
    { order: { customer: { name: has } } },
    { order: paid },
    // A replacement order was paid for on the order it replaces.
    { order: { exchangeLinks: { some: { originalOrderItem: { order: paid } } } } },
  ];
  const number = orderNumberFrom(search);
  if (number !== null) any.push({ order: { orderNumber: number } });
  const start = refundIdStart(search);
  if (start) {
    const found = await getDb().$queryRaw<{ id: string }[]>`SELECT id FROM refund_request WHERE replace(id::text, '-', '') LIKE ${`${start}%`} LIMIT 50`;
    any.push({ id: { in: found.map((r) => r.id) } });
  }
  return { OR: any };
}

/** One page of requests, the longest waiting first, with a count for every status from the same search. */
export async function listRefundQueue(actorId: string, raw: unknown) {
  await assertPermission(actorId, VIEW);
  const filter = filterInput.parse(raw);
  await prepareWaitingRefunds();
  const db = getDb();
  const searched = await searchWhere(filter.search);
  const where: Prisma.RefundRequestWhereInput = filter.status ? { AND: [searched, { status: filter.status }] } : searched;
  const [grouped, total, rows] = await Promise.all([
    db.refundRequest.groupBy({ by: ["status"], where: searched, _count: { _all: true } }),
    db.refundRequest.count({ where }),
    db.refundRequest.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, status: true, amountPaise: true, reason: true, supportReference: true, createdAt: true,
        order: { select: { orderNumber: true, customer: { select: { name: true } } } },
      },
    }),
  ]);
  return {
    filter,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts: REFUND_STATUSES.map((status) => ({ status, count: grouped.find((g) => g.status === status)?._count._all ?? 0 })),
    rows: rows.map((r) => ({
      id: r.id,
      code: refundCode(r.id),
      ticket: r.supportReference ?? "",
      order: orderLabel(r.order.orderNumber),
      customer: r.order.customer.name,
      reason: r.reason,
      amountPaise: Number(r.amountPaise),
      status: r.status,
      askedLabel: when(r.createdAt),
    })),
  };
}

/** Everything a decision rests on, for one request. Null if there is no such request. */
export async function getRefundCase(actorId: string, refundId: string) {
  await assertPermission(actorId, VIEW);
  if (!z.uuid().safeParse(refundId).success) return null;
  await prepareWaitingRefund(refundId);
  const db = getDb();
  const r = await db.refundRequest.findUnique({
    where: { id: refundId },
    include: {
      lines: { select: { orderItemId: true, unitOrdinals: true, moneyPaise: true, couponPaise: true, pointsPaise: true } },
      returnRequest: { include: { evidence: { select: { id: true, fileName: true, createdAt: true } } } },
      attempts: { orderBy: { occurredAt: "asc" }, select: { id: true, reference: true, outcome: true, occurredAt: true } },
      questions: { orderBy: [{ askedAt: "asc" }, { id: "asc" }] },
      order: {
        select: {
          id: true, orderNumber: true, confirmedAt: true,
          customer: { select: { name: true } },
          invoice: { select: { invoiceNumber: true } },
          events: { where: { type: "ITEM_CANCELLED" }, select: { occurredAt: true, data: true } },
          items: {
            orderBy: { lineNumber: "asc" },
            select: {
              id: true, productName: true, quantity: true, cancelledQuantity: true, unitAllocations: true,
              stitchingPaise: true, colourPaise: true, discountPaise: true, pointsPaise: true, couponPaise: true, paidPaise: true, exchangeCreditPaise: true,
              refundLines: { select: { moneyPaise: true, couponPaise: true, pointsPaise: true, refundRequest: { select: { id: true, status: true } } } },
            },
          },
          refundRequests: {
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: { id: true, status: true, amountPaise: true, reason: true, reviewNote: true, reviewedAt: true, createdAt: true, reviewer: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!r) return null;

  const { order } = r;
  const payments = await paymentsFor(db, order.id);
  const affected = new Set(r.lines.map((l) => l.orderItemId));
  const cancelled = order.events.find((e) => z.object({ refundRequestId: z.literal(r.id) }).safeParse(e.data).success);
  const ret = r.returnRequest;
  // A pickup alone proves nothing: the goods must be received, or the cancellation confirmed.
  const proven = ret
    ? ret.status === "RECEIVED" || ret.status === "ACCEPTED" || ret.status === "COMPLETED"
    : order.items.some((i) => affected.has(i.id) && i.cancelledQuantity > 0);
  const paid = payments.attempts.find((p) => p.outcome === "SUCCESS");
  const note = await db.auditLog.findFirst({
    where: { target: `refund:${r.id}`, action: { in: ["refund.prepare", "refund.prepare.exception"] } },
    orderBy: { createdAt: "desc" },
    select: { action: true, changes: true, createdAt: true },
  });
  const exception = z.object({ after: z.object({ reason: z.string() }) }).safeParse(note?.changes);

  const staffIds = r.questions.flatMap((q) => [q.askedById, q.answeredById]).filter((id): id is string => id !== null);
  const names = new Map((await db.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } })).map((s) => [s.id, s.name]));
  // Evidence that arrived after the latest question is marked, so it is not missed on return.
  const askedAt = r.questions.at(-1)?.askedAt;

  return {
    id: r.id,
    version: r.version,
    code: refundCode(r.id),
    status: r.status,
    amountPaise: Number(r.amountPaise),
    reason: r.reason,
    ticket: r.supportReference ?? "",
    askedLabel: when(r.createdAt),
    preparedLabel: note?.action === "refund.prepare" ? when(note.createdAt) : null,
    // Whole days between the request and its preparation; only worth explaining when it is more than a day.
    preparedAfterDays: note?.action === "refund.prepare" ? Math.floor((note.createdAt.getTime() - r.createdAt.getTime()) / 86_400_000) : 0,
    exception: r.status === "REQUESTED" && note?.action === "refund.prepare.exception" && exception.success ? exception.data.after.reason : null,
    couponPaise: r.lines.reduce((sum, l) => sum + Number(l.couponPaise), 0),
    pointsPaise: r.lines.reduce((sum, l) => sum + Number(l.pointsPaise), 0),
    order: { id: order.id, number: orderLabel(order.orderNumber), placedLabel: when(order.confirmedAt), customer: order.customer.name },
    invoiceNumber: order.invoice?.invoiceNumber ?? null,
    proof: {
      proven,
      cancelled: !ret && proven,
      summary: ret
        ? `Return ${requestCode(ret.id)} · ${ret.status.toLowerCase().replace(/_/g, " ")} · ${ret.reason.toLowerCase().replace(/_/g, " ")}`
        : proven
          ? `Cancellation confirmed${cancelled ? ` on ${when(cancelled.occurredAt)}` : ""}`
          : "No confirmed cancellation or received return is on record",
      note: ret?.note ?? "",
      photos: (ret?.evidence ?? []).map((p) => ({ id: p.id, fileName: p.fileName, added: askedAt !== undefined && p.createdAt > askedAt })),
    },
    questions: r.questions.map((q) => ({
      id: q.id,
      question: q.question,
      askedBy: names.get(q.askedById) ?? "Finance",
      askedLabel: when(q.askedAt),
      answer: q.answeredAt ? { text: q.answer ?? "", by: names.get(q.answeredById ?? "") ?? "Customer Support", atLabel: when(q.answeredAt) } : null,
    })),
    /** The operation the simulator may report on now. Null unless money is on its way. */
    payoutReference: r.status === "PROCESSING" ? payoutReference(r.id, r.attempts.length) : null,
    items: order.items.map((i) => {
      const line = r.lines.find((l) => l.orderItemId === i.id);
      const claims = (paise: (l: (typeof i.refundLines)[number]) => bigint): Claim[] =>
        i.refundLines.map((l) => ({ status: l.refundRequest.status, paise: Number(paise(l)), current: l.refundRequest.id === r.id }));
      // Paid amounts come from the units, so a replacement shows what was paid for the piece it replaced.
      const units = unitsOf(i.unitAllocations);
      const paidBy = sumUnits(units);
      return {
        id: i.id,
        name: i.productName,
        quantity: i.quantity,
        cancelledQuantity: i.cancelledQuantity,
        feesPaise: Number(i.stitchingPaise + i.colourPaise),
        discountPaise: Number(i.discountPaise),
        paidPaise: Number(i.paidPaise),
        creditPaise: Number(i.exchangeCreditPaise),
        couponPaise: Number(i.couponPaise),
        pointsPaise: Number(i.pointsPaise),
        requested: line
          ? {
              units: line.unitOrdinals.length,
              calculation: sumUnits(line.unitOrdinals.flatMap((n) => (units[n - 1] ? [units[n - 1]] : []))),
              money: balance(Number(collectedPaise(i)), claims((l) => l.moneyPaise)),
              coupon: balance(units.length ? paidBy.couponPaise : Number(i.couponPaise), claims((l) => l.couponPaise)),
              points: balance(units.length ? paidBy.pointsPaise : Number(i.pointsPaise), claims((l) => l.pointsPaise)),
            }
          : null,
      };
    }),
    destination: paid ? { method: paid.method, reference: paid.reference } : null,
    payments: payments.attempts,
    attempts: r.attempts.map((a) => ({ id: a.id, reference: a.reference, outcome: a.outcome, atLabel: when(a.occurredAt) })),
    requests: order.refundRequests.map((x) => ({
      id: x.id,
      code: refundCode(x.id),
      current: x.id === r.id,
      status: x.status,
      amountPaise: Number(x.amountPaise),
      reason: x.reason,
      askedLabel: when(x.createdAt),
      decision: x.reviewedAt ? { by: x.reviewer?.name ?? "Finance", atLabel: when(x.reviewedAt), note: x.reviewNote ?? "" } : null,
    })),
  };
}
export type RefundCase = NonNullable<Awaited<ReturnType<typeof getRefundCase>>>;

/** A return photo behind a refund request, for the person who decides it. */
export async function readRefundPhoto(actorId: string, photoId: string) {
  await assertPermission(actorId, VIEW);
  if (!z.uuid().safeParse(photoId).success) return null;
  const photo = await getDb().returnEvidence.findFirst({
    where: { id: photoId, returnRequest: { refundRequests: { some: {} } } },
    select: { objectKey: true, fileName: true, mimeType: true },
  });
  if (!photo) return null;
  return { fileName: photo.fileName, mimeType: photo.mimeType, bytes: await getReturnPhoto(photo.objectKey) };
}

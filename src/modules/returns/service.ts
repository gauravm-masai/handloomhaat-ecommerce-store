import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { lineConfigSchema, stitchingSummary } from "@/modules/cart/config";
import { orderLabel } from "@/modules/checkout/service";
import { mediaUrl } from "@/modules/content/media";
import { advanceOrder } from "@/modules/fulfilment/service";
import { thumbnailSrcSet } from "@/modules/storefront/picture";
import { advanceReturnsFor } from "./advance";
import { collectedPaise, lastEligibleDay, needsEvidence, needsReview, reasonsFor, REASONS, REMEDIES, requestCode, returnBlock, type ReturnBlock } from "./rules";

const MAIL_SUBJECT = (code: string) => `Pickup scheduled for return ${code}`;

export const returnInput = z.object({
  orderId: z.uuid(),
  itemId: z.uuid(),
  remedy: z.enum(REMEDIES),
  reason: z.enum(REASONS),
  note: z.string().trim().max(800).default(""),
});

export type EvidenceMeta = { objectKey: string; fileName: string; mimeType: string; sizeBytes: number };

export type ReturnOutcome =
  | { kind: "created"; returnId: string; code: string }
  | { kind: "existing"; returnId: string; code: string }
  | { kind: "unavailable"; reason: ReturnBlock | "REASON" | "NO_PAYMENT" }
  | { kind: "invalid"; errors: Partial<Record<"reason" | "evidence", string>> }
  | { kind: "not_found" };

/**
 * Starts a return or same-product exchange for one delivered line of the
 * shopper's own order. The shipping timer is brought up to date, then, with the
 * order row held, the line is checked again: delivered, inside the seven
 * calendar days, a reason allowed for it, and no request already made. A second
 * request for the same line opens the first. A late claim (damage, defect or wrong
 * item) or one on a made-to-order piece is held for a support executive, with a
 * ticket; otherwise pickup and receipt follow one minute apart on their own. The
 * line is returned whole.
 */
export async function createReturn(customerId: string, raw: unknown, evidence: EvidenceMeta | null, now: Date = new Date()): Promise<ReturnOutcome> {
  const parsed = returnInput.safeParse(raw);
  if (!parsed.success) return { kind: "not_found" };
  const { orderId, itemId, remedy, reason, note } = parsed.data;
  if (!(await getDb().order.findFirst({ where: { id: orderId, customerId }, select: { id: true } }))) return { kind: "not_found" };
  await advanceOrder(orderId, now);

  return getDb().$transaction(async (tx): Promise<ReturnOutcome> => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findFirst({
      where: { id: orderId, customerId },
      include: { items: { where: { id: itemId }, include: { returnRequests: true } }, events: { where: { type: "DELIVERED" }, select: { occurredAt: true } }, customer: { select: { email: true } } },
    });
    const item = order?.items[0];
    if (!order || !item) return { kind: "not_found" };

    const existing = item.returnRequests[0];
    if (existing) return { kind: "existing", returnId: existing.id, code: requestCode(existing.id) };

    const block = returnBlock({ delivered: order.events[0]?.occurredAt ?? null, cancelled: item.cancelledQuantity > 0, hasRequest: false }, now);
    const late = block === "WINDOW_CLOSED";
    if (block && !late) return { kind: "unavailable", reason: block };
    // After the window only damage, a defect or the wrong item can still be claimed.
    if (!reasonsFor(item.customised || late).includes(reason)) return { kind: "unavailable", reason: late ? "WINDOW_CLOSED" : "REASON" };
    const review = needsReview(item.customised, late);
    if (remedy === "REFUND" && collectedPaise(item) === 0n) return { kind: "unavailable", reason: "NO_PAYMENT" };
    if (needsEvidence(reason) && !evidence) return { kind: "invalid", errors: { evidence: "required" } };

    const ret = await tx.returnRequest.create({
      data: {
        orderItemId: item.id,
        requestKey: `item:${item.id}`,
        unitOrdinals: Array.from({ length: item.quantity }, (_, i) => i + 1),
        reason,
        note,
        remedy,
        nextDueAt: review ? null : new Date(now.getTime() + 60_000),
        createdAt: now,
        ...(evidence ? { evidence: { create: evidence } } : {}),
      },
      select: { id: true },
    });
    const code = requestCode(ret.id);
    await tx.orderEvent.create({ data: { orderId, eventKey: `return:${ret.id}:RETURN_REQUESTED`, type: "RETURN_REQUESTED", actorKind: "CUSTOMER", actorId: customerId, occurredAt: now, data: { returnRequestId: ret.id } } });
    await tx.mailMessage.create({
      data: {
        eventKey: `return-requested:${ret.id}`,
        recipient: order.customer.email,
        template: "return-requested",
        subject: review ? `Return ${code} is waiting for review` : MAIL_SUBJECT(code),
        body: `Your ${remedy === "REFUND" ? "return" : "exchange"} ${code} for order ${orderLabel(order.orderNumber)} ${review ? "is received. A support executive will review it before any pickup." : "is confirmed. Pickup is scheduled."}`,
      },
    });
    if (review) {
      await tx.ticket.create({
        data: {
          customerId,
          orderId,
          requestKey: `return:${ret.id}`,
          category: "RETURN",
          subject: `Return ${code} needs review`,
          messages: {
            create: [
              { sequence: 1, authorKind: "CUSTOMER", authorId: customerId, body: note || `I would like ${remedy === "REFUND" ? "a refund" : "an exchange"} for ${item.productName}.` },
              { sequence: 2, authorKind: "SYSTEM", kind: "STATUS_CHANGE", body: `${late ? "Claim after the seven-day window" : "Claim on a made-to-order piece"}. Waiting for a support executive.` },
            ],
          },
        },
      });
    }
    return { kind: "created", returnId: ret.id, code };
  });
}

// ───────────────────────────── Reading ─────────────────────────────

export type RequestView = {
  code: string;
  remedy: "REFUND" | "EXCHANGE";
  reason: string;
  note: string;
  status: "REQUESTED" | "PICKED_UP" | "RECEIVED" | "ACCEPTED" | "REJECTED" | "COMPLETED";
  /** Held for a support executive; no pickup yet. */
  waiting: boolean;
  /** Where it is, as a step the page names: pickup scheduled, picked up, received, then the remedy. */
  createdLabel: string;
  refund: { status: string; amountPaise: number } | null;
  replacement: { id: string; number: string } | null;
  finished: boolean;
};

export type ReturnLine = {
  orderId: string;
  orderNumber: string;
  itemId: string;
  name: string;
  eyebrow: string;
  details: string[];
  amountPaise: number;
  imageUrl: string | null;
  imageSrcSet?: string;
  customised: boolean;
  deliveredLabel: string;
  eligibleThroughLabel: string;
  block: ReturnBlock | null;
  reasons: readonly string[];
  /** After the window: the reasons a support executive can still review. Empty otherwise. */
  lateReasons: readonly string[];
  /** A request on this line waits for a support executive. */
  reviewed: boolean;
  paymentMethod: string | null;
  request: RequestView | null;
  pickup: { name: string; lines: string; city: string };
};

const IST = "Asia/Kolkata";
const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: IST, ...opts }).format(d);
const itemProduct = z.object({ colour: z.string(), size: z.string(), imageKey: z.string().nullable() });
const address = z.object({ delivery: z.object({ recipientName: z.string(), line1: z.string(), line2: z.string().optional(), city: z.string(), state: z.string(), pincode: z.string() }) });

/**
 * Every line the shopper has had delivered, and every line with a request, with
 * what can be done about it. Reading brings the shopper's returns up to date
 * first. Only their own orders are read.
 */
export async function getReturnLines(customerId: string, now: Date = new Date()): Promise<ReturnLine[]> {
  await advanceReturnsFor(customerId, now);
  const db = getDb();
  const orders = await db.order.findMany({
    where: { customerId, OR: [{ status: "DELIVERED" }, { items: { some: { returnRequests: { some: {} } } } }] },
    orderBy: [{ confirmedAt: "desc" }, { id: "asc" }],
    take: 50,
    include: {
      events: { where: { type: "DELIVERED" }, select: { occurredAt: true } },
      items: {
        orderBy: { lineNumber: "asc" },
        include: {
          returnRequests: { include: { refundRequests: { select: { status: true, amountPaise: true } }, exchangeLinks: { select: { replacementOrder: { select: { id: true, orderNumber: true } } } } } },
        },
      },
      checkoutAttempt: { include: { payments: { where: { outcome: "SUCCESS" }, take: 1 } } },
    },
  });

  return orders.flatMap((order) => {
    const delivered = order.events[0]?.occurredAt ?? null;
    const addr = address.safeParse(order.addressSnapshot);
    return order.items.flatMap((item): ReturnLine[] => {
      const req = item.returnRequests[0] ?? null;
      if (!req && !delivered) return [];
      const config = lineConfigSchema.safeParse(item.configSnapshot);
      const product = itemProduct.safeParse(item.productSnapshot);
      const refund = req?.refundRequests[0] ?? null;
      const replacement = req?.exchangeLinks[0]?.replacementOrder ?? null;
      const d = addr.success ? addr.data.delivery : null;
      return [
        {
          orderId: order.id,
          orderNumber: orderLabel(order.orderNumber),
          itemId: item.id,
          name: item.productName,
          eyebrow: `${item.weave} · ${item.state}`,
          details: [product.success ? product.data.colour : "", product.success ? product.data.size : "", config.success ? stitchingSummary(config.data.stitching) : "", config.success ? (config.data.customColour ?? "") : ""].filter(Boolean),
          amountPaise: Number(collectedPaise(item)),
          imageUrl: product.success && product.data.imageKey ? mediaUrl(product.data.imageKey) : null,
          imageSrcSet: product.success && product.data.imageKey ? thumbnailSrcSet(product.data.imageKey) : undefined,
          customised: item.customised,
          deliveredLabel: delivered ? fmt(delivered, { day: "numeric", month: "long", year: "numeric" }) : "",
          eligibleThroughLabel: delivered ? fmt(lastEligibleDay(delivered), { day: "numeric", month: "long", year: "numeric" }) : "",
          block: returnBlock({ delivered, cancelled: item.cancelledQuantity > 0, hasRequest: !!req }, now),
          reasons: reasonsFor(item.customised),
          lateReasons: !req && delivered && returnBlock({ delivered, cancelled: item.cancelledQuantity > 0, hasRequest: false }, now) === "WINDOW_CLOSED" ? reasonsFor(true) : [],
          reviewed: needsReview(item.customised, false),
          paymentMethod: order.checkoutAttempt.payments[0]?.method ?? null,
          request: req
            ? {
                code: requestCode(req.id),
                remedy: req.remedy,
                reason: req.reason,
                note: req.note,
                status: req.status,
                waiting: req.status === "REQUESTED" && !req.nextDueAt,
                createdLabel: fmt(req.createdAt, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }),
                refund: refund ? { status: refund.status, amountPaise: Number(refund.amountPaise) } : null,
                replacement: replacement ? { id: replacement.id, number: orderLabel(replacement.orderNumber) } : null,
                finished: req.status === "COMPLETED" || req.status === "ACCEPTED" || req.status === "REJECTED",
              }
            : null,
          pickup: { name: d?.recipientName ?? "", lines: d ? [d.line1, d.line2].filter(Boolean).join(", ") : "", city: d ? `${d.city}, ${d.state} ${d.pincode}` : "" },
        },
      ];
    });
  });
}

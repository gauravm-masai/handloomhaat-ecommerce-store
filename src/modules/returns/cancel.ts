import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { advanceOrder } from "@/modules/fulfilment/service";
import { prepareRefund } from "@/modules/finance/prepare";
import { paidLine, restoreForCancelled } from "@/modules/loyalty/service";
import { collectedPaise } from "./rules";
import { cancelBlock, type ShippingStatus } from "@/modules/fulfilment/rules";

export const cancelInput = z.object({
  orderId: z.uuid(),
  /** The lines to cancel. The browser names them; whether they may be cancelled is decided here. */
  itemIds: z.array(z.uuid()).min(1).max(50),
});

export type CancelOutcome =
  | { kind: "cancelled"; refundPaise: number; lines: number; repeat: boolean }
  | { kind: "unavailable"; reason: "CUSTOMISED" | "PACKING" | "CANCELLED" }
  | { kind: "not_found" }
  | { kind: "invalid" };

const label = (n: number) => `HH-${String(n).padStart(6, "0")}`;

/**
 * Cancels the chosen ready lines of the shopper's own order, once. The shipping
 * timer is brought up to date first, then in one transaction with the order row
 * held the rule is checked again, so a cancel that loses the race against
 * packing is refused rather than quietly accepted. Other lines are untouched.
 * One refund request covers the money paid for these lines; its business key
 * names the order and lines, so a retry finds it instead of making another.
 * Finance, not this code, decides and pays the refund.
 */
export async function cancelLines(customerId: string, raw: unknown, now: Date = new Date()): Promise<CancelOutcome> {
  const parsed = cancelInput.safeParse(raw);
  if (!parsed.success) return { kind: "invalid" };
  const { orderId } = parsed.data;
  const itemIds = [...new Set(parsed.data.itemIds)].sort();

  // Bring shipping up to date. This is a read of the clock only; the decision is made again below under the lock.
  const owned = await getDb().order.findFirst({ where: { id: orderId, customerId }, select: { id: true } });
  if (!owned) return { kind: "not_found" };
  await advanceOrder(orderId, now);

  return getDb().$transaction(async (tx): Promise<CancelOutcome> => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findFirst({
      where: { id: orderId, customerId },
      include: { items: { orderBy: { lineNumber: "asc" } }, events: { where: { type: "PACKING_STARTED" }, select: { id: true } }, customer: { select: { email: true } } },
    });
    if (!order) return { kind: "not_found" };

    const chosen = itemIds.map((id) => order.items.find((i) => i.id === id));
    if (chosen.some((c) => !c)) return { kind: "not_found" };
    const lines = chosen.filter((c): c is NonNullable<typeof c> => !!c);

    // A repeat of a cancellation that already went through returns it, not an error.
    const businessKey = `cancel:${orderId}:${itemIds.join(",")}`;
    const existing = await tx.refundRequest.findUnique({ where: { businessKey }, select: { amountPaise: true } });
    if (existing) return { kind: "cancelled", refundPaise: Number(existing.amountPaise), lines: lines.length, repeat: true };

    const facts = { status: order.status as ShippingStatus, packingStarted: order.events.length > 0, nextDueAt: order.nextDueAt };
    for (const line of lines) {
      const block = cancelBlock(facts, line, now);
      if (block) return { kind: "unavailable", reason: block };
    }

    const refundPaise = lines.reduce((sum, l) => sum + Number(collectedPaise(l)), 0);
    const refund = await tx.refundRequest.create({
      data: {
        orderId,
        businessKey,
        amountPaise: BigInt(refundPaise),
        reason: "Cancelled before packing",
        lines: {
          create: lines.map((l) => ({ orderItemId: l.id, unitOrdinals: Array.from({ length: l.quantity }, (_, i) => i + 1), moneyPaise: collectedPaise(l) })),
        },
      },
      select: { id: true },
    });
    for (const line of lines) {
      await tx.orderItem.update({ where: { id: line.id }, data: { cancelledQuantity: line.quantity } });
      await tx.orderEvent.create({
        data: { orderId, eventKey: `cancel:${line.id}`, type: "ITEM_CANCELLED", actorKind: "CUSTOMER", actorId: customerId, occurredAt: now, data: { refundRequestId: refund.id } },
      });
    }

    // The lines are now confirmed cancelled, so the AI Finance Agent can prepare the amount for Finance.
    await prepareRefund(tx, refund.id, now);

    // Points and gift coupon the lines used go back, once. Offer use stays counted: the offer was used on a confirmed order.
    await restoreForCancelled(tx, orderId, lines.map((l) => l.id), now);
    // A cancelled replacement gives back what paid for the piece it replaced.
    for (const line of lines) {
      const paid = await paidLine(tx, line.id);
      if (paid.id !== line.id) await restoreForCancelled(tx, paid.orderId, [paid.id], now);
    }

    // The order is cancelled only when no line is left to ship.
    const stillActive = order.items.some((i) => !itemIds.includes(i.id) && i.cancelledQuantity < i.quantity);
    if (!stillActive) {
      await tx.order.update({ where: { id: orderId }, data: { status: "CANCELLED", nextDueAt: null } });
      await tx.orderEvent.create({ data: { orderId, eventKey: `order:${orderId}:CANCELLED`, type: "ORDER_CANCELLED", actorKind: "CUSTOMER", actorId: customerId, occurredAt: now } });
    }

    await tx.mailMessage.create({
      data: {
        eventKey: `cancellation:${refund.id}`,
        recipient: order.customer.email,
        template: "cancellation",
        subject: `Cancellation recorded for order ${label(order.orderNumber)}`,
        body: `Your cancellation for order ${label(order.orderNumber)} is recorded. A refund of ${refundPaise / 100} rupees has been requested and is waiting for Finance.`,
      },
    });
    return { kind: "cancelled", refundPaise, lines: lines.length, repeat: false };
  });
}

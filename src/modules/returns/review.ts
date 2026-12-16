import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { STEP_MS } from "@/modules/fulfilment/rules";
import { requestCode } from "./rules";

const decision = z.discriminatedUnion("approve", [
  z.object({ approve: z.literal(true) }),
  z.object({ approve: z.literal(false), reason: z.string().trim().min(1).max(600) }),
]);

export type ReviewOutcome = { ok: true } | { ok: false; problem: "missing" | "decided" | "reason" };

/**
 * A Human Customer Support Executive decides a return that was held for review
 * (late, or for a made-to-order piece). The shopper's own request is the record of
 * the remedy and reason they confirmed. Approval starts the automatic pickup;
 * declining needs a reason, which they can read. The order row is held, so of two
 * decisions only the first counts. Money is still decided by Finance alone.
 */
export async function decideReturn(actorId: string, returnId: string, raw: unknown, now: Date = new Date()): Promise<ReviewOutcome> {
  await assertPermission(actorId, "fulfilment.exception.resolve");
  if (!z.uuid().safeParse(returnId).success) return { ok: false, problem: "missing" };
  const parsed = decision.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "reason" };

  return getDb().$transaction(async (tx): Promise<ReviewOutcome> => {
    const found = await tx.returnRequest.findUnique({ where: { id: returnId }, select: { orderItem: { select: { orderId: true } } } });
    if (!found) return { ok: false, problem: "missing" };
    const orderId = found.orderItem.orderId;
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const ret = await tx.returnRequest.findUniqueOrThrow({
      where: { id: returnId },
      select: { status: true, nextDueAt: true, orderItem: { select: { order: { select: { customerId: true, customer: { select: { email: true } } } } } } },
    });
    if (ret.status !== "REQUESTED" || ret.nextDueAt) return { ok: false, problem: "decided" };

    const approve = parsed.data.approve;
    const code = requestCode(returnId);
    await tx.returnRequest.update({ where: { id: returnId }, data: approve ? { nextDueAt: new Date(now.getTime() + STEP_MS) } : { status: "REJECTED" } });
    const type = approve ? "RETURN_APPROVED" : "RETURN_DECLINED";
    await tx.orderEvent.create({ data: { orderId, eventKey: `return:${returnId}:${type}`, type, actorKind: "STAFF", actorId: actorId, occurredAt: now, data: { returnRequestId: returnId } } });

    const said = parsed.data.approve ? `Return ${code} is approved. Pickup has been requested.` : `Return ${code} is not accepted: ${parsed.data.reason}`;
    const ticket = await tx.ticket.findUnique({ where: { customerId_requestKey: { customerId: ret.orderItem.order.customerId, requestKey: `return:${returnId}` } }, select: { id: true } });
    if (ticket) {
      const last = await tx.ticketMessage.aggregate({ where: { ticketId: ticket.id }, _max: { sequence: true } });
      await tx.ticketMessage.create({ data: { ticketId: ticket.id, sequence: (last._max.sequence ?? 0) + 1, authorKind: "STAFF", authorId: actorId, body: said } });
    }
    await tx.mailMessage.create({
      data: {
        eventKey: `return-review:${returnId}`,
        recipient: ret.orderItem.order.customer.email,
        template: approve ? "return-approved" : "return-declined",
        subject: `Return ${code} ${approve ? "approved" : "not accepted"}`,
        body: approve ? said : `Return ${code} was not accepted. Sign in and open Customer support to read why.`,
      },
    });
    await audit(tx, actorId, { action: `support.return.${approve ? "approve" : "decline"}`, target: `return:${returnId}` });
    return { ok: true };
  });
}

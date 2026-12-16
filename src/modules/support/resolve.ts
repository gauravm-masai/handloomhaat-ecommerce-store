import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { ticketCode } from "./rules";

// Closing a case (PRD-06 J09). A case stays open while anything promised on it
// has no outcome. The server checks this; the screen only shows the list.

const HANDLE = "support.escalation.handle";

/** What still has no outcome, in words for the executive. Empty means the ticket may be resolved. */
async function commitments(db: Prisma.TransactionClient, ticket: { id: string; status: string; orderId: string | null }): Promise<string[]> {
  const found: string[] = [];
  if (ticket.status === "WAITING_CUSTOMER") found.push("The customer has not sent the information you asked for.");
  if (await db.paymentQuestion.count({ where: { ticketId: ticket.id, answeredAt: null } })) found.push("Finance has not answered the payment question.");
  const { orderId } = ticket;
  if (!orderId) return found;
  const returns = await db.returnRequest.count({ where: { orderItem: { orderId }, status: { in: ["REQUESTED", "PICKED_UP"] } } });
  const replacements = await db.exchangeLink.count({ where: { originalOrderItem: { orderId }, replacementOrder: { is: { status: { in: ["PLACED", "PACKED", "SHIPPED"] } } } } });
  const refunds = await db.refundRequest.count({ where: { orderId, status: { in: ["REQUESTED", "PENDING_REVIEW", "PROCESSING"] } } });
  if (returns) found.push("A return on this order is still in progress.");
  if (replacements) found.push("A replacement for this order has not been delivered.");
  if (refunds) found.push("A refund on this order is still waiting for Finance.");
  return found;
}

export async function openCommitments(actorId: string, ticketId: string): Promise<string[]> {
  await assertPermission(actorId, HANDLE);
  if (!z.uuid().safeParse(ticketId).success) return [];
  const db = getDb();
  const ticket = await db.ticket.findUnique({ where: { id: ticketId }, select: { id: true, status: true, orderId: true } });
  return ticket ? commitments(db, ticket) : [];
}

export type ResolveOutcome =
  | { ok: true }
  | { ok: false; problem: "denied" | "missing" | "closed" | "not_owner" | "empty" | "blocked" };

const input = z.object({ summary: z.string().trim().min(1).max(600) });

/**
 * The owner resolves their ticket with a summary the customer reads. The order is
 * locked before the ticket, as everywhere, so a refund or return cannot appear
 * between the check and the change. The customer is told once per round.
 */
export async function resolveTicket(actorId: string, ticketId: string, raw: unknown, now: Date = new Date()): Promise<ResolveOutcome> {
  await assertPermission(actorId, HANDLE);
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  if (!z.uuid().safeParse(ticketId).success) return { ok: false, problem: "missing" };
  const { summary } = parsed.data;

  return getDb().$transaction(async (tx): Promise<ResolveOutcome> => {
    const about = await tx.ticket.findUnique({ where: { id: ticketId }, select: { orderId: true } });
    if (!about) return { ok: false, problem: "missing" };
    if (about.orderId) await tx.$queryRaw`SELECT id FROM orders WHERE id = ${about.orderId}::uuid FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM ticket WHERE id = ${ticketId}::uuid FOR UPDATE`;
    const ticket = await tx.ticket.findUniqueOrThrow({
      where: { id: ticketId },
      select: { id: true, ticketNumber: true, status: true, orderId: true, ownerId: true, interaction: true, resolutionSummary: true, customer: { select: { email: true } } },
    });
    // Pressing the button twice is not an error.
    if (ticket.status === "RESOLVED" && ticket.ownerId === actorId && ticket.resolutionSummary === summary) return { ok: true };
    if (ticket.status === "RESOLVED" || ticket.status === "CLOSED") return { ok: false, problem: "closed" };
    if (ticket.ownerId !== actorId) return { ok: false, problem: "not_owner" };
    if ((await commitments(tx, ticket)).length > 0) return { ok: false, problem: "blocked" };

    await tx.ticket.update({ where: { id: ticketId }, data: { status: "RESOLVED", resolvedAt: now, resolutionSummary: summary } });
    const last = await tx.ticketMessage.aggregate({ where: { ticketId }, _max: { sequence: true } });
    await tx.ticketMessage.create({ data: { ticketId, sequence: (last._max.sequence ?? 0) + 1, kind: "STATUS_CHANGE", authorKind: "STAFF", authorId: actorId, body: `Resolved · ${summary}` } });
    const code = ticketCode(ticket.ticketNumber);
    await tx.mailMessage.create({
      data: {
        eventKey: `ticket-resolved:${ticketId}:${ticket.interaction}`,
        recipient: ticket.customer.email,
        template: "ticket-resolved",
        subject: `Your request ${code} is resolved`,
        body: `Ticket ${code} is marked resolved. Sign in and open Customer support to read the summary, rate the help, or reopen it.`,
      },
    });
    await audit(tx, actorId, { action: "support.ticket.resolve", target: `ticket:${ticketId}` });
    return { ok: true };
  });
}

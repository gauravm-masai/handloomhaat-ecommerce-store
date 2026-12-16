import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { formatInr } from "@/lib/money";
import { assertPermission, audit } from "@/modules/access/guard";
import { orderLabel } from "@/modules/checkout/service";
import { collectedPaise, requestCode } from "@/modules/returns/rules";
import { ticketCode } from "./rules";

// Where Human Support meets Finance (PRD-06 J06, J08). Support asks for payment
// facts and requests refunds. It never approves, declines or pays one.

const HANDLE = "support.escalation.handle";
const ADVISE = "payment.dispute.advise";
const OPEN = ["QUEUED", "IN_PROGRESS", "WAITING_CUSTOMER"];

export type FinanceOutcome =
  | { ok: true }
  | { ok: false; problem: "denied" | "missing" | "closed" | "not_owner" | "empty" | "pending" | "answered" | "not_eligible" }
  | { ok: false; problem: "exists"; status: string };

const when = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);

/**
 * The ticket, held, if the actor owns it and it is still open and about an order.
 * The order row is locked first: a cancel or a return decision takes it before it
 * writes on the ticket, and locking in the other order could deadlock.
 */
async function ownedTicket(tx: Prisma.TransactionClient, actorId: string, ticketId: string) {
  if (!z.uuid().safeParse(ticketId).success) return { ok: false as const, problem: "missing" as const };
  const about = await tx.ticket.findUnique({ where: { id: ticketId }, select: { orderId: true } });
  if (about?.orderId) await tx.$queryRaw`SELECT id FROM orders WHERE id = ${about.orderId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM ticket WHERE id = ${ticketId}::uuid FOR UPDATE`;
  const ticket = await tx.ticket.findUnique({ where: { id: ticketId }, select: { ticketNumber: true, status: true, ownerId: true, orderId: true, customer: { select: { email: true } } } });
  if (!ticket || !ticket.orderId) return { ok: false as const, problem: "missing" as const };
  if (!OPEN.includes(ticket.status)) return { ok: false as const, problem: "closed" as const };
  if (ticket.ownerId !== actorId) return { ok: false as const, problem: "not_owner" as const };
  return { ok: true as const, ticket: { ...ticket, orderId: ticket.orderId } };
}

async function addEntry(tx: Prisma.TransactionClient, ticketId: string, entry: { kind: "MESSAGE" | "INTERNAL_NOTE"; authorId: string; body: string }) {
  const last = await tx.ticketMessage.aggregate({ where: { ticketId }, _max: { sequence: true } });
  await tx.ticketMessage.create({ data: { ticketId, sequence: (last._max.sequence ?? 0) + 1, authorKind: "STAFF", ...entry } });
}

/**
 * The money taken for an order. A replacement order has no payment of its own, so
 * it is followed back to the order that was paid for.
 */
export async function paymentsFor(db: Prisma.TransactionClient, orderId: string) {
  let id = orderId;
  for (let hop = 0; hop < 10; hop++) {
    const order = await db.order.findUnique({
      where: { id },
      select: {
        orderNumber: true,
        checkoutAttempt: { select: { payments: { orderBy: { occurredAt: "asc" }, select: { id: true, reference: true, method: true, amountPaise: true, outcome: true, occurredAt: true } } } },
        exchangeLinks: { take: 1, select: { originalOrderItem: { select: { orderId: true } } } },
      },
    });
    if (!order) break;
    const original = order.exchangeLinks[0]?.originalOrderItem.orderId;
    if (order.checkoutAttempt.payments.length > 0 || !original) {
      return {
        orderNumber: orderLabel(order.orderNumber),
        attempts: order.checkoutAttempt.payments.map((p) => ({ id: p.id, reference: p.reference, method: p.method, amountPaise: Number(p.amountPaise), outcome: p.outcome, atLabel: when(p.occurredAt) })),
      };
    }
    id = original;
  }
  return { orderNumber: "", attempts: [] };
}

// ───────────────────────────── Refunds ─────────────────────────────

/**
 * What of each line may still be refunded: the money collected for units that were
 * cancelled or returned and accepted, less what requests not declined already claim.
 * A pickup alone, or an exchange, makes nothing refundable.
 */
async function refundLines(db: Prisma.TransactionClient, orderId: string) {
  const items = await db.orderItem.findMany({
    where: { orderId },
    orderBy: { lineNumber: "asc" },
    select: {
      id: true, productName: true, quantity: true, cancelledQuantity: true, paidPaise: true, exchangeCreditPaise: true,
      returnRequests: { select: { id: true, remedy: true, status: true } },
      refundLines: { orderBy: { refundRequest: { createdAt: "desc" } }, select: { moneyPaise: true, refundRequest: { select: { id: true, status: true, supportReference: true } } } },
    },
  });
  return items.map((i) => {
    const returned = i.returnRequests.find((r) => r.remedy === "REFUND" && (r.status === "ACCEPTED" || r.status === "COMPLETED"));
    const units = returned ? i.quantity : i.cancelledQuantity;
    const eligible = Math.floor((Number(collectedPaise(i)) * units) / i.quantity);
    const live = i.refundLines.filter((l) => l.refundRequest.status !== "DECLINED");
    const claimed = live.reduce((sum, l) => sum + Number(l.moneyPaise), 0);
    return {
      itemId: i.id,
      name: i.productName,
      quantity: i.quantity,
      reason: returned ? `Return ${requestCode(returned.id)} accepted` : i.cancelledQuantity > 0 ? "Cancelled" : "",
      returnId: returned?.id ?? null,
      remainingPaise: Math.max(0, eligible - claimed),
      existing: live[0]?.refundRequest ?? null,
      attempts: i.refundLines.length,
    };
  });
}

const refundInput = z.object({ itemId: z.uuid(), reason: z.string().trim().min(1).max(400) });

/**
 * Asks Finance to refund one line from a ticket. The server works out the amount;
 * the executive gives only the line and the reason. If a live request already
 * covers it, that one is kept (and given the ticket number) and nothing is added.
 */
export async function requestRefund(actorId: string, ticketId: string, raw: unknown): Promise<FinanceOutcome> {
  await assertPermission(actorId, "refund.request");
  await assertPermission(actorId, HANDLE);
  const parsed = refundInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  const { itemId, reason } = parsed.data;

  return getDb().$transaction(async (tx): Promise<FinanceOutcome> => {
    const owned = await ownedTicket(tx, actorId, ticketId);
    if (!owned.ok) return owned;
    const { ticket } = owned;
    // The order is held, so the amounts cannot move underneath.
    const line = (await refundLines(tx, ticket.orderId)).find((l) => l.itemId === itemId);
    if (!line) return { ok: false, problem: "missing" };
    const code = ticketCode(ticket.ticketNumber);
    if (line.remainingPaise === 0) {
      if (!line.existing) return { ok: false, problem: "not_eligible" };
      if (!line.existing.supportReference) await tx.refundRequest.update({ where: { id: line.existing.id }, data: { supportReference: code } });
      return { ok: false, problem: "exists", status: line.existing.status };
    }

    const amount = BigInt(line.remainingPaise);
    const refund = await tx.refundRequest.create({
      data: {
        orderId: ticket.orderId,
        returnRequestId: line.returnId,
        businessKey: `support:${itemId}:${line.attempts}`,
        supportReference: code,
        amountPaise: amount,
        reason,
        lines: { create: { orderItemId: itemId, unitOrdinals: Array.from({ length: line.quantity }, (_, i) => i + 1), moneyPaise: amount } },
      },
      select: { id: true },
    });
    const said = `A refund of ${formatInr(line.remainingPaise)} for ${line.name} has been requested and is waiting for Finance.`;
    await addEntry(tx, ticketId, { kind: "MESSAGE", authorId: actorId, body: said });
    await tx.orderEvent.create({ data: { orderId: ticket.orderId, eventKey: `refund:${refund.id}:requested`, type: "REFUND_REQUESTED", actorKind: "STAFF", actorId, data: { refundRequestId: refund.id } } });
    await tx.mailMessage.create({ data: { eventKey: `refund-requested:${refund.id}`, recipient: ticket.customer.email, template: "refund-requested", subject: `Refund requested on ticket ${code}`, body: said } });
    await audit(tx, actorId, { action: "support.refund.request", target: `refund:${refund.id}`, after: { amountPaise: line.remainingPaise, ticket: code } });
    return { ok: true };
  });
}

// ───────────────────────────── Payment questions ─────────────────────────────

const questionInput = z.object({ question: z.string().trim().min(1).max(600) });

/** The owner asks Finance about the payment. Support keeps the ticket, and only one question is open at a time. */
export async function askFinance(actorId: string, ticketId: string, raw: unknown): Promise<FinanceOutcome> {
  await assertPermission(actorId, HANDLE);
  const parsed = questionInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  return getDb().$transaction(async (tx): Promise<FinanceOutcome> => {
    const owned = await ownedTicket(tx, actorId, ticketId);
    if (!owned.ok) return owned;
    if (await tx.paymentQuestion.findFirst({ where: { ticketId, answeredAt: null }, select: { id: true } })) return { ok: false, problem: "pending" };
    await tx.paymentQuestion.create({ data: { ticketId, orderId: owned.ticket.orderId, question: parsed.data.question, askedById: actorId } });
    await addEntry(tx, ticketId, { kind: "INTERNAL_NOTE", authorId: actorId, body: `Asked Finance: ${parsed.data.question}` });
    await audit(tx, actorId, { action: "support.finance.ask", target: `ticket:${ticketId}` });
    return { ok: true };
  });
}

const answerInput = z.object({ confirmed: z.boolean(), reason: z.string().trim().min(1).max(600) });

/** The Finance Manager records whether the payment is confirmed, once, with a reason. It goes back to the ticket privately. */
export async function answerPaymentQuestion(actorId: string, questionId: string, raw: unknown, now: Date = new Date()): Promise<FinanceOutcome> {
  await assertPermission(actorId, ADVISE);
  const parsed = answerInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  if (!z.uuid().safeParse(questionId).success) return { ok: false, problem: "missing" };
  const { confirmed, reason } = parsed.data;
  return getDb().$transaction(async (tx): Promise<FinanceOutcome> => {
    const question = await tx.paymentQuestion.findUnique({ where: { id: questionId }, select: { ticketId: true } });
    if (!question) return { ok: false, problem: "missing" };
    await tx.$queryRaw`SELECT id FROM ticket WHERE id = ${question.ticketId}::uuid FOR UPDATE`;
    const written = await tx.paymentQuestion.updateMany({ where: { id: questionId, answeredAt: null }, data: { confirmed, reason, answeredById: actorId, answeredAt: now } });
    if (written.count === 0) return { ok: false, problem: "answered" };
    await addEntry(tx, question.ticketId, { kind: "INTERNAL_NOTE", authorId: actorId, body: `Finance: payment ${confirmed ? "confirmed" : "not confirmed"}. ${reason}` });
    await audit(tx, actorId, { action: "finance.payment.answer", target: `ticket:${question.ticketId}`, after: { confirmed } });
    return { ok: true };
  });
}

/** Questions for Finance, open ones first. Finance sees the order, its payments and the question, never the chat. */
export async function listPaymentQuestions(actorId: string) {
  await assertPermission(actorId, ADVISE);
  const db = getDb();
  const include = { ticket: { select: { ticketNumber: true, subject: true, category: true, priority: true } }, order: { select: { orderNumber: true, totalPaise: true } } };
  const [open, answered] = await Promise.all([
    db.paymentQuestion.findMany({ where: { answeredAt: null }, orderBy: [{ askedAt: "asc" }, { id: "asc" }], take: 50, include }),
    db.paymentQuestion.findMany({ where: { answeredAt: { not: null } }, orderBy: { answeredAt: "desc" }, take: 20, include }),
  ]);
  const view = async (q: (typeof open)[number]) => ({
    id: q.id,
    ticket: ticketCode(q.ticket.ticketNumber),
    subject: q.ticket.subject,
    category: q.ticket.category,
    priority: q.ticket.priority,
    order: orderLabel(q.order.orderNumber),
    totalPaise: Number(q.order.totalPaise),
    question: q.question,
    askedLabel: when(q.askedAt),
    payments: await paymentsFor(db, q.orderId),
    answer: q.answeredAt ? { confirmed: q.confirmed === true, reason: q.reason ?? "", atLabel: when(q.answeredAt) } : null,
  });
  return { open: await Promise.all(open.map(view)), answered: await Promise.all(answered.map(view)) };
}

/** What a ticket's owner can do with Finance: its payments, questions so far and each line's refund position. */
export async function ticketFinance(actorId: string, ticketId: string) {
  await assertPermission(actorId, HANDLE);
  if (!z.uuid().safeParse(ticketId).success) return null;
  const db = getDb();
  const ticket = await db.ticket.findUnique({ where: { id: ticketId }, select: { orderId: true, paymentQuestions: { orderBy: { askedAt: "asc" } } } });
  if (!ticket?.orderId) return null;
  const [payments, lines] = await Promise.all([paymentsFor(db, ticket.orderId), refundLines(db, ticket.orderId)]);
  return {
    payments,
    questions: ticket.paymentQuestions.map((q) => ({
      id: q.id,
      question: q.question,
      askedLabel: when(q.askedAt),
      answer: q.answeredAt ? `Payment ${q.confirmed ? "confirmed" : "not confirmed"}. ${q.reason ?? ""}` : null,
    })),
    lines: lines.map((l) => ({ itemId: l.itemId, name: l.name, reason: l.reason, remainingPaise: l.remainingPaise, existingStatus: l.existing?.status ?? null })),
  };
}
export type TicketFinance = NonNullable<Awaited<ReturnType<typeof ticketFinance>>>;

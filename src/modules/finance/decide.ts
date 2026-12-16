import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { formatInr } from "@/lib/money";
import { assertPermission, audit } from "@/modules/access/guard";
import { orderLabel } from "@/modules/checkout/service";
import { paidLine, restoreForCancelled, reverseEarnings } from "@/modules/loyalty/service";
import { paymentsFor } from "@/modules/support/finance";
import { ticketNumberFrom } from "@/modules/support/rules";
import { checkRefund } from "./prepare";
import { payoutReference, refundCode } from "./rules";

// The Human Finance Manager's decision and the simulated payout (PRD-07 J05,
// J06). Only refund.process may approve, decline or pay, and no AI identity can
// hold it. Each step holds the order's row, so two clicks act once.

const DECIDE = "refund.process";

export type DecisionOutcome =
  | { ok: true }
  | { ok: false; problem: "denied" | "missing" | "empty" | "state" | "stale" | "waiting" | "no_payment" | "pending" | "answered" }
  | { ok: false; problem: "evidence"; reason: string };

const version = z.number().int().min(1);
const text = z.string().trim().min(1).max(600);
const decisionInput = z.object({ version, note: text });
const resultInput = z.object({ reference: z.string().min(1).max(80), outcome: z.enum(["SUCCESS", "FAILURE"]) });

async function held(tx: Prisma.TransactionClient, refundId: string) {
  if (!z.uuid().safeParse(refundId).success) return null;
  const found = await tx.refundRequest.findUnique({ where: { id: refundId }, select: { orderId: true } });
  if (!found) return null;
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${found.orderId}::uuid FOR UPDATE`;
  return tx.refundRequest.findUnique({
    where: { id: refundId },
    include: {
      lines: { select: { orderItemId: true, moneyPaise: true, couponPaise: true, orderItem: { select: { productName: true } } } },
      attempts: { select: { reference: true, outcome: true } },
      questions: { where: { answeredAt: null }, select: { id: true } },
      order: { select: { orderNumber: true, customer: { select: { email: true } } } },
    },
  });
}
type Held = NonNullable<Awaited<ReturnType<typeof held>>>;

/** Keeps Support informed on the ticket the request came from. Private: the customer never reads it. */
async function noteTicket(tx: Prisma.TransactionClient, supportReference: string | null, actorId: string, body: string) {
  const ticketNumber = ticketNumberFrom(supportReference ?? "");
  if (ticketNumber === null) return;
  const ticket = await tx.ticket.findUnique({ where: { ticketNumber }, select: { id: true } });
  if (!ticket) return;
  await tx.$queryRaw`SELECT id FROM ticket WHERE id = ${ticket.id}::uuid FOR UPDATE`;
  const last = await tx.ticketMessage.aggregate({ where: { ticketId: ticket.id }, _max: { sequence: true } });
  await tx.ticketMessage.create({ data: { ticketId: ticket.id, sequence: (last._max.sequence ?? 0) + 1, kind: "INTERNAL_NOTE", authorKind: "STAFF", authorId: actorId, body } });
}

const event = (tx: Prisma.TransactionClient, refund: Held, type: string, key: string, actorId: string, at: Date) =>
  tx.orderEvent.create({ data: { orderId: refund.orderId, eventKey: `refund:${refund.id}:${key}`, type, actorKind: "STAFF", actorId, occurredAt: at, data: { refundRequestId: refund.id } } });

const mail = (tx: Prisma.TransactionClient, refund: Held, key: string, subject: string, body: string) =>
  tx.mailMessage.create({ data: { eventKey: `refund-${key}:${refund.id}`, recipient: refund.order.customer.email, template: `refund-${key.split(":")[0]}`, subject, body } });

/** Reserves the amount and moves the request to Processing. Nothing is paid yet. */
export async function approveRefund(actorId: string, refundId: string, raw: unknown, now: Date = new Date()): Promise<DecisionOutcome> {
  await assertPermission(actorId, DECIDE);
  const parsed = decisionInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  return getDb().$transaction(async (tx): Promise<DecisionOutcome> => {
    const refund = await held(tx, refundId);
    if (!refund) return { ok: false, problem: "missing" };
    if (refund.status !== "PENDING_REVIEW") return { ok: false, problem: "state" };
    if (refund.version !== parsed.data.version) return { ok: false, problem: "stale" };
    if (refund.questions.length > 0) return { ok: false, problem: "waiting" };
    // Checked again now: units and amounts may have moved since it was prepared.
    const checked = await checkRefund(tx, refund.id);
    if (!checked || checked.reason) return { ok: false, problem: "evidence", reason: checked?.reason ?? "The request could not be checked" };
    if (checked.moneyPaise !== Number(refund.amountPaise)) return { ok: false, problem: "evidence", reason: "The amount no longer matches what was prepared" };
    if (checked.moneyPaise > 0 && !(await paymentsFor(tx, refund.orderId)).attempts.some((p) => p.outcome === "SUCCESS")) return { ok: false, problem: "no_payment" };

    await tx.refundRequest.update({ where: { id: refund.id }, data: { status: "PROCESSING", reviewerId: actorId, reviewedAt: now, reviewNote: parsed.data.note, version: { increment: 1 } } });
    await event(tx, refund, "REFUND_APPROVED", `approved:${refund.version}`, actorId, now);
    await audit(tx, actorId, { action: "finance.refund.approve", target: `refund:${refund.id}`, after: { note: parsed.data.note, amountPaise: checked.moneyPaise } });
    const code = refundCode(refund.id);
    await mail(tx, refund, `processing:${refund.version}`, `Refund ${code} is being processed`, `Your refund ${code} for order ${orderLabel(refund.order.orderNumber)} is approved and being processed. We will tell you when it is complete.`);
    return { ok: true };
  });
}

/** Declines with a private reason. No money moves and the units are free again. */
export async function declineRefund(actorId: string, refundId: string, raw: unknown, now: Date = new Date()): Promise<DecisionOutcome> {
  await assertPermission(actorId, DECIDE);
  const parsed = decisionInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  return getDb().$transaction(async (tx): Promise<DecisionOutcome> => {
    const refund = await held(tx, refundId);
    if (!refund) return { ok: false, problem: "missing" };
    if (refund.status !== "REQUESTED" && refund.status !== "PENDING_REVIEW") return { ok: false, problem: "state" };
    if (refund.version !== parsed.data.version) return { ok: false, problem: "stale" };

    await tx.refundRequest.update({ where: { id: refund.id }, data: { status: "DECLINED", reviewerId: actorId, reviewedAt: now, reviewNote: parsed.data.note, version: { increment: 1 } } });
    if (refund.returnRequestId) await tx.returnRequest.update({ where: { id: refund.returnRequestId }, data: { status: "COMPLETED" } });
    await event(tx, refund, "REFUND_DECLINED", "declined", actorId, now);
    await audit(tx, actorId, { action: "finance.refund.decline", target: `refund:${refund.id}`, after: { note: parsed.data.note } });
    const code = refundCode(refund.id);
    // The reason is internal: the customer is told the outcome and where to ask.
    await mail(tx, refund, "declined", `Refund ${code} was declined`, `Finance declined refund ${code} for order ${orderLabel(refund.order.orderNumber)}. No money has moved. Contact support to ask for a review.`);
    await noteTicket(tx, refund.supportReference, actorId, `Finance declined ${code}. ${parsed.data.note}`);
    return { ok: true };
  });
}

/**
 * The simulated payment provider's answer for a request being processed. It is
 * accepted once per operation reference: a repeat changes nothing, and a late or
 * unknown reference is refused.
 */
export async function recordPayoutResult(actorId: string, refundId: string, raw: unknown, now: Date = new Date()): Promise<DecisionOutcome> {
  await assertPermission(actorId, DECIDE);
  const parsed = resultInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  const { reference, outcome } = parsed.data;
  return getDb().$transaction(async (tx): Promise<DecisionOutcome> => {
    const refund = await held(tx, refundId);
    if (!refund) return { ok: false, problem: "missing" };
    const earlier = refund.attempts.find((a) => a.reference === reference);
    if (earlier) return earlier.outcome === outcome ? { ok: true } : { ok: false, problem: "stale" };
    if (refund.status !== "PROCESSING" || reference !== payoutReference(refund.id, refund.attempts.length)) return { ok: false, problem: "stale" };

    await tx.refundAttempt.create({ data: { refundRequestId: refund.id, reference, outcome, occurredAt: now } });
    const failed = outcome === "FAILURE";
    await tx.refundRequest.update({ where: { id: refund.id }, data: { status: failed ? "PENDING_REVIEW" : "COMPLETED", version: { increment: 1 } } });
    await event(tx, refund, failed ? "REFUND_FAILED" : "REFUND_COMPLETED", `result:${reference}`, actorId, now);
    await audit(tx, actorId, { action: failed ? "finance.refund.payout_failed" : "finance.refund.complete", target: `refund:${refund.id}`, after: { reference } });
    const code = refundCode(refund.id);
    // A failure returns it to the manager and tells the customer nothing.
    if (failed) return { ok: true };

    // Points and coupon go back, and earned points are taken back, on the line that was actually paid for.
    for (const line of refund.lines) {
      const paid = await paidLine(tx, line.orderItemId);
      await restoreForCancelled(tx, paid.orderId, [paid.id], now);
      await reverseEarnings(tx, paid.id, `refund:${refund.id}`, now);
    }
    if (refund.returnRequestId) await tx.returnRequest.update({ where: { id: refund.returnRequestId }, data: { status: "COMPLETED" } });

    const money = Number(refund.amountPaise);
    const coupon = refund.lines.reduce((sum, l) => sum + Number(l.couponPaise), 0);
    const paidBack = [money ? `${formatInr(money)} to your payment method` : "", coupon ? `${formatInr(coupon)} to your gift coupon` : ""].filter(Boolean).join(" and ") || "nothing in money";
    const items = refund.lines.map((l) => l.orderItem.productName).join(", ");
    await mail(tx, refund, "completed", `Refund ${code} completed`, `Refund ${code} for ${items} on order ${orderLabel(refund.order.orderNumber)} is complete: ${paidBack}. Payment reference ${reference}.`);
    await noteTicket(tx, refund.supportReference, actorId, `Finance completed ${code}: ${formatInr(money)}, payment reference ${reference}.`);
    return { ok: true };
  });
}

/** Asks Customer Support for clarification. The request stays where it is and cannot be approved until answered. */
export async function askRefundQuestion(actorId: string, refundId: string, raw: unknown): Promise<DecisionOutcome> {
  await assertPermission(actorId, DECIDE);
  const parsed = decisionInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  return getDb().$transaction(async (tx): Promise<DecisionOutcome> => {
    const refund = await held(tx, refundId);
    if (!refund) return { ok: false, problem: "missing" };
    if (refund.status !== "REQUESTED" && refund.status !== "PENDING_REVIEW") return { ok: false, problem: "state" };
    if (refund.version !== parsed.data.version) return { ok: false, problem: "stale" };
    if (refund.questions.length > 0) return { ok: false, problem: "pending" };
    await tx.refundQuestion.create({ data: { refundRequestId: refund.id, question: parsed.data.note, askedById: actorId } });
    await tx.refundRequest.update({ where: { id: refund.id }, data: { version: { increment: 1 } } });
    await audit(tx, actorId, { action: "finance.refund.ask", target: `refund:${refund.id}`, after: { note: parsed.data.note } });
    await noteTicket(tx, refund.supportReference, actorId, `Finance asks about ${refundCode(refund.id)}: ${parsed.data.note}`);
    return { ok: true };
  });
}

/** Support's answer, once. It goes back to Finance and changes no amount or status. */
export async function answerRefundQuestion(actorId: string, questionId: string, raw: unknown, now: Date = new Date()): Promise<DecisionOutcome> {
  await assertPermission(actorId, "support.escalation.handle");
  const parsed = z.object({ answer: text }).safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "empty" };
  if (!z.uuid().safeParse(questionId).success) return { ok: false, problem: "missing" };
  return getDb().$transaction(async (tx): Promise<DecisionOutcome> => {
    const question = await tx.refundQuestion.findUnique({ where: { id: questionId }, select: { refundRequestId: true } });
    if (!question) return { ok: false, problem: "missing" };
    const refund = await held(tx, question.refundRequestId);
    if (!refund) return { ok: false, problem: "missing" };
    const written = await tx.refundQuestion.updateMany({ where: { id: questionId, answeredAt: null }, data: { answer: parsed.data.answer, answeredById: actorId, answeredAt: now } });
    if (written.count === 0) return { ok: false, problem: "answered" };
    await tx.refundRequest.update({ where: { id: refund.id }, data: { version: { increment: 1 } } });
    await audit(tx, actorId, { action: "support.refund.answer", target: `refund:${refund.id}`, after: { answer: parsed.data.answer } });
    await noteTicket(tx, refund.supportReference, actorId, `Answered Finance about ${refundCode(refund.id)}: ${parsed.data.answer}`);
    return { ok: true };
  });
}

/** Questions waiting for Customer Support, the longest waiting first. */
export async function listRefundQuestions(actorId: string) {
  await assertPermission(actorId, "support.escalation.handle");
  const rows = await getDb().refundQuestion.findMany({
    where: { answeredAt: null },
    orderBy: [{ askedAt: "asc" }, { id: "asc" }],
    take: 20,
    select: { id: true, question: true, refundRequestId: true, refundRequest: { select: { orderId: true, supportReference: true, order: { select: { orderNumber: true } } } } },
  });
  return rows.map((q) => ({
    id: q.id,
    code: refundCode(q.refundRequestId),
    question: q.question,
    orderId: q.refundRequest.orderId,
    order: orderLabel(q.refundRequest.order.orderNumber),
    ticket: q.refundRequest.supportReference ?? "",
  }));
}

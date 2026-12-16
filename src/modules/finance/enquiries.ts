import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { orderLabel } from "@/modules/checkout/service";
import { paymentsFor } from "@/modules/support/finance";
import { orderNumberFrom, ticketCode, ticketNumberFrom } from "@/modules/support/rules";
import { when } from "./format";
import { paymentChecks } from "./records";

// Payment questions Human Support has asked about a ticket (PRD-07 J03). Finance
// sees the order, its payments and the question, never the chat or the messages.
// The finding itself is recorded by answerPaymentQuestion in the support module.

const PAGE_SIZE = 10;

const filterInput = z.object({
  search: z.string().trim().max(80).catch(""),
  state: z.enum(["", "OPEN", "ANSWERED"]).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

/** What the search box matches: ticket, order or payment reference, or the customer's name. */
function searchWhere(search: string): Prisma.PaymentQuestionWhereInput {
  if (!search) return {};
  const has = { contains: search, mode: "insensitive" as const };
  const paid = { checkoutAttempt: { payments: { some: { reference: has } } } };
  const any: Prisma.PaymentQuestionWhereInput[] = [
    { order: { customer: { name: has } } },
    { order: paid },
    // A replacement order was paid for on the order it replaces.
    { order: { exchangeLinks: { some: { originalOrderItem: { order: paid } } } } },
  ];
  const ticket = ticketNumberFrom(search);
  if (ticket !== null) any.push({ ticket: { ticketNumber: ticket } });
  const order = orderNumberFrom(search);
  if (order !== null) any.push({ order: { orderNumber: order } });
  return { OR: any };
}

/** One page of enquiries: those still to be answered first, the longest waiting at the top. */
export async function listPaymentEnquiries(actorId: string, raw: unknown) {
  await assertPermission(actorId, "payment.dispute.advise");
  const filter = filterInput.parse(raw);
  const db = getDb();
  const searched = searchWhere(filter.search);
  const state = filter.state === "OPEN" ? { answeredAt: null } : filter.state === "ANSWERED" ? { answeredAt: { not: null } } : {};
  const where: Prisma.PaymentQuestionWhereInput = { AND: [searched, state] };
  const [total, open, all, rows] = await Promise.all([
    db.paymentQuestion.count({ where }),
    db.paymentQuestion.count({ where: { AND: [searched, { answeredAt: null }] } }),
    db.paymentQuestion.count({ where: searched }),
    db.paymentQuestion.findMany({
      where,
      orderBy: [{ answeredAt: { sort: "desc", nulls: "first" } }, { askedAt: "asc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        ticket: { select: { ticketNumber: true, subject: true, category: true, priority: true } },
        order: { select: { orderNumber: true, totalPaise: true, customer: { select: { name: true } }, invoice: { select: { invoiceNumber: true } } } },
      },
    }),
  ]);

  const staffIds = rows.flatMap((q) => [q.askedById, ...(q.answeredById ? [q.answeredById] : [])]);
  const staff = await db.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } });
  const nameOf = (id: string | null) => staff.find((s) => s.id === id)?.name ?? "A staff member";

  const views = rows.map(async (q) => {
    const payments = await paymentsFor(db, q.orderId);
    const checks = await paymentChecks(payments.attempts.map((p) => p.id));
    const successes = payments.attempts.filter((p) => p.outcome === "SUCCESS");
    const order = orderLabel(q.order.orderNumber);
    return {
      id: q.id,
      ticket: ticketCode(q.ticket.ticketNumber),
      subject: q.ticket.subject,
      category: q.ticket.category,
      priority: q.ticket.priority,
      orderId: q.orderId,
      order,
      totalPaise: Number(q.order.totalPaise),
      customer: q.order.customer.name,
      invoiceNumber: q.order.invoice?.invoiceNumber ?? null,
      question: q.question,
      askedBy: nameOf(q.askedById),
      askedLabel: when(q.askedAt),
      paidFor: payments.orderNumber || order,
      paidPaise: successes.reduce((sum, p) => sum + p.amountPaise, 0),
      successes: successes.length,
      attempts: payments.attempts.map((p) => ({ ...p, ...checks.get(p.id)! })),
      answer: q.answeredAt ? { confirmed: q.confirmed === true, reason: q.reason ?? "", by: nameOf(q.answeredById), atLabel: when(q.answeredAt) } : null,
    };
  });

  return { filter, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), counts: { open, answered: all - open }, rows: await Promise.all(views) };
}

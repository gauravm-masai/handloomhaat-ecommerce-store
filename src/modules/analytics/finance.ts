import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { verifyPayment } from "@/modules/finance/rules";
import { paymentSummary, refundSummary, type Try } from "./finance-rules";
import type { PeriodQuery } from "./period";
import { compare, readPeriod, windowOf } from "./service";

type Window = { gte: Date; lt: Date };

async function readTries(window: Window): Promise<Try[]> {
  const rows = await getDb().paymentAttempt.findMany({
    where: { occurredAt: window },
    select: { method: true, outcome: true, amountPaise: true, checkoutAttempt: { select: { order: { select: { totalPaise: true, invoice: { select: { totalPaise: true } } } } } } },
  });
  return rows.map((p) => {
    const { order } = p.checkoutAttempt;
    const checked = verifyPayment({
      outcome: p.outcome,
      amountPaise: Number(p.amountPaise),
      order: order ? { totalPaise: Number(order.totalPaise), invoiceTotalPaise: order.invoice ? Number(order.invoice.totalPaise) : null } : null,
    });
    return { method: p.method, paise: Number(p.amountPaise), outcome: p.outcome, verified: checked.state === "VERIFIED" };
  });
}

/** Only states, times and amounts: no reason, note or reviewer is read. */
async function readRefunds(before: Date) {
  const rows = await getDb().refundRequest.findMany({
    where: { createdAt: { lt: before } },
    select: { status: true, amountPaise: true, createdAt: true, reviewedAt: true, attempts: { select: { outcome: true, occurredAt: true } } },
  });
  return rows.map((r) => ({
    status: r.status,
    paise: Number(r.amountPaise),
    createdAt: r.createdAt,
    reviewedAt: r.reviewedAt,
    attempts: r.attempts.map((a) => ({ outcome: a.outcome, at: a.occurredAt })),
  }));
}

/** Orders Support asked Finance to confirm a payment for, each once, at the order total. */
async function readEnquiries(window: Window) {
  const rows = await getDb().paymentQuestion.findMany({ where: { askedAt: window }, distinct: ["orderId"], select: { order: { select: { totalPaise: true } } } });
  return { count: rows.length, paise: rows.reduce((sum, r) => sum + Number(r.order.totalPaise), 0) };
}

/** Simulated money in and out. Aggregates only; nothing can be approved or changed from here. */
export async function getFinanceReport(actorId: string, query: PeriodQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.report.view");
  const { period, facts } = await readPeriod(query, now);
  const window = windowOf(period);
  const [tries, refunds, enquiries] = await Promise.all([readTries(window), readRefunds(window.lt), readEnquiries(window)]);
  const methods = paymentSummary(tries);
  const states = refundSummary(refunds, window.gte, window.lt);
  const { totals, previousTotals, daily } = compare(period, facts);
  const receipts = (from: { net: unknown; refunds: unknown }) => (typeof from.net === "number" && typeof from.refunds === "number" ? from.net + from.refunds : ("unavailable" as const));
  return {
    period,
    refreshedAt: now,
    totals,
    previousTotals,
    daily,
    receipts: receipts(totals),
    previousReceipts: receipts(previousTotals),
    methods,
    states,
    enquiries,
    unmatched: { count: methods.reduce((n, m) => n + m.unmatched.count, 0), paise: methods.reduce((n, m) => n + m.unmatched.paise, 0) },
  };
}
export type FinanceReport = Awaited<ReturnType<typeof getFinanceReport>>;

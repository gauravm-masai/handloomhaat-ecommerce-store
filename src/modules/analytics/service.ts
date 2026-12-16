import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { verifyPayment } from "@/modules/finance/rules";
import { istDate, istDayStart } from "@/modules/marketing/rules";
import { type Facts, type MetricKey, type Timed, valuesFor } from "./metrics";
import { addDays, daysIn, type Period, type PeriodQuery, type Range, resolvePeriod } from "./period";

// The Business Owner's reads. Aggregates only: no name, contact, address,
// measurement, message or note is returned, and nothing is written.

type Window = { gte: Date; lt: Date };

export const windowOf = ({ from, to }: Range): Window => ({ gte: istDayStart(from), lt: istDayStart(addDays(to, 1)) });

/** Exchange replacements are orders, but nothing new is sold, so they book nothing. */
async function readOrders(window: Window) {
  const rows = await getDb().order.findMany({
    where: { confirmedAt: window },
    select: {
      confirmedAt: true,
      totalPaise: true,
      checkoutAttempt: { select: { purpose: true, payments: { where: { outcome: "SUCCESS" }, select: { method: true } } } },
    },
  });
  return rows.map((o) => {
    const exchange = o.checkoutAttempt.purpose === "EXCHANGE";
    return { at: o.confirmedAt, paise: exchange ? 0 : Number(o.totalPaise), method: o.checkoutAttempt.payments[0]?.method ?? (exchange ? "EXCHANGE" : "COVERED") };
  });
}

/** Money received: successful payments that agree with their order and invoice, as Finance verifies them. */
async function readReceipts(window: Window): Promise<Timed[]> {
  const rows = await getDb().paymentAttempt.findMany({
    where: { outcome: "SUCCESS", occurredAt: window },
    select: { occurredAt: true, amountPaise: true, checkoutAttempt: { select: { order: { select: { totalPaise: true, invoice: { select: { totalPaise: true } } } } } } },
  });
  return rows.flatMap((p) => {
    const { order } = p.checkoutAttempt;
    const checked = verifyPayment({
      outcome: "SUCCESS",
      amountPaise: Number(p.amountPaise),
      order: order ? { totalPaise: Number(order.totalPaise), invoiceTotalPaise: order.invoice ? Number(order.invoice.totalPaise) : null } : null,
    });
    return checked.state === "VERIFIED" ? [{ at: p.occurredAt, paise: Number(p.amountPaise) }] : [];
  });
}

/** The database allows one successful payout for a request, so each refund counts once. */
async function readRefunds(window: Window): Promise<Timed[]> {
  const rows = await getDb().refundAttempt.findMany({
    where: { outcome: "SUCCESS", occurredAt: window, refundRequest: { status: "COMPLETED" } },
    select: { occurredAt: true, refundRequest: { select: { amountPaise: true } } },
  });
  return rows.map((r) => ({ at: r.occurredAt, paise: Number(r.refundRequest.amountPaise) }));
}

/** When each ticket was opened, resolved and reopened. The message words stay here. */
export async function readTickets(before: Date) {
  const rows = await getDb().ticket.findMany({
    where: { createdAt: { lt: before } },
    select: {
      id: true,
      createdAt: true,
      resolvedAt: true,
      humanAssisted: true,
      ratings: { select: { interaction: true, score: true } },
      messages: {
        where: { kind: "STATUS_CHANGE", OR: [{ body: { startsWith: "Resolved ·" } }, { body: { startsWith: "Reopened ·" } }] },
        select: { createdAt: true, body: true },
      },
    },
  });
  return rows.map((t) => {
    const changes = t.messages.map((m) => ({ at: m.createdAt, resolved: m.body.startsWith("Resolved") }));
    if (changes.length === 0 && t.resolvedAt) changes.push({ at: t.resolvedAt, resolved: true });
    return {
      id: t.id,
      createdAt: t.createdAt,
      changes,
      humanAsked: t.humanAssisted,
      ratings: t.ratings.map((r) => ({ round: r.interaction, score: r.score })),
    };
  });
}

/** A source that fails is reported as unavailable, and the rest of the page still loads. */
async function source<T>(name: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    console.error(`analytics: ${name} could not be read`, error instanceof Error ? error.message : "");
    return null;
  }
}

export async function readPeriod(query: PeriodQuery, now: Date) {
  const period = resolvePeriod(query, istDate(now));
  const window = windowOf({ from: period.previous.from, to: period.to });
  const [orders, receipts, refunds, tickets] = await Promise.all([
    source("orders", () => readOrders(window)),
    source("payments", () => readReceipts(window)),
    source("refunds", () => readRefunds(window)),
    source("tickets", () => readTickets(window.lt)),
  ]);
  const facts: Facts = { orders, receipts, refunds, tickets };
  return { period, facts, orders };
}

export function compare(period: Period, facts: Facts) {
  const days = daysIn(period);
  const before = daysIn(period.previous);
  return {
    totals: valuesFor(facts, days),
    previousTotals: valuesFor(facts, before),
    daily: days.map((day, i) => ({ day, values: valuesFor(facts, [day]), previousDay: before[i], previousValues: valuesFor(facts, [before[i]]) })),
  };
}

export const METHODS = [["UPI", "UPI"], ["CARD", "Card"], ["NET_BANKING", "Net banking"], ["COVERED", "Nothing to pay"], ["EXCHANGE", "Exchange"]] as const;

async function topProducts(period: Period) {
  const rows = await getDb().orderItem.groupBy({
    by: ["productId", "productName"],
    where: { order: { confirmedAt: windowOf(period), checkoutAttempt: { purpose: "PURCHASE" } } },
    _sum: { quantity: true },
    orderBy: [{ _sum: { quantity: "desc" } }, { productName: "asc" }],
    take: 4,
  });
  return rows.map((r) => ({ label: r.productName, count: r._sum.quantity ?? 0 }));
}

export async function getOverview(actorId: string, query: PeriodQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.dashboard.view");
  const { period, facts, orders } = await readPeriod(query, now);
  const selected = new Set(daysIn(period));
  const current = orders?.filter((o) => selected.has(istDate(o.at))) ?? null;
  return {
    period,
    refreshedAt: now,
    ...compare(period, facts),
    products: await source("products", () => topProducts(period)),
    mix: current && METHODS.map(([method, label]) => ({ label, count: current.filter((o) => o.method === method).length })).filter((m) => m.count > 0),
  };
}
export type Overview = Awaited<ReturnType<typeof getOverview>>;

export async function getMetric(actorId: string, key: MetricKey, query: PeriodQuery, now: Date = new Date()) {
  await assertPermission(actorId, "report.metric.view");
  const { period, facts } = await readPeriod(query, now);
  return { key, period, refreshedAt: now, ...compare(period, facts) };
}
export type MetricDetail = Awaited<ReturnType<typeof getMetric>>;

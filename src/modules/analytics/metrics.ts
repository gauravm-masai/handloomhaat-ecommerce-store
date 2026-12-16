// How the six headline figures are worked out from recorded facts (PRD-08 J01, J02
// and J08). Pure, so the arithmetic is tested without a database. Money is paise.
import { formatInr } from "@/lib/money";
import { istDate, istDayStart } from "@/modules/marketing/rules";

export const METRICS = [
  { key: "booked", label: "Booked sales", money: true, basis: "Totals of orders confirmed on each day, after discounts, points and gift coupons. Tax and extra services are included. An exchange replacement adds nothing." },
  { key: "net", label: "Net collections", money: true, basis: "Verified simulated receipts less completed simulated refunds, each on the day it happened." },
  { key: "orders", label: "Confirmed orders", money: false, basis: "Each confirmed order once, on the day it was confirmed. Failed payments are not orders." },
  { key: "aov", label: "Average order value", money: true, basis: "Booked sales divided by confirmed orders. A day without orders has no average." },
  { key: "refunds", label: "Completed refunds", money: true, basis: "Simulated money returned, on the day the refund completed." },
  { key: "tickets", label: "Open tickets", money: false, basis: "Tickets still open at the end of each day. The headline is the last day, not a sum." },
] as const;

export type MetricKey = (typeof METRICS)[number]["key"];
export const isMetric = (key: string): key is MetricKey => METRICS.some((m) => m.key === key);

export type Timed = { at: Date; paise: number };
export type TicketLife = { createdAt: Date; changes: { at: Date; resolved: boolean }[] };

/** A source that could not be read is null, which is not the same as empty. */
export type Facts = { orders: Timed[] | null; receipts: Timed[] | null; refunds: Timed[] | null; tickets: TicketLife[] | null };

/** A number; null when there is nothing to divide by; "unavailable" when the records could not be read. */
export type Value = number | null | "unavailable";
export type Values = Record<MetricKey, Value>;

const openAt = (ticket: TicketLife, end: Date) =>
  ticket.createdAt < end && !ticket.changes.filter((c) => c.at < end).sort((a, b) => a.at.getTime() - b.at.getTime()).at(-1)?.resolved;

/** The figures for a run of India-time days, in order, taken together. */
export function valuesFor(facts: Facts, days: string[]): Values {
  const inside = new Set(days);
  const within = (rows: Timed[] | null) => rows?.filter((r) => inside.has(istDate(r.at))) ?? null;
  const sum = (rows: Timed[]) => rows.reduce((total, r) => total + r.paise, 0);
  const orders = within(facts.orders);
  const receipts = within(facts.receipts);
  const refunds = within(facts.refunds);
  const close = new Date(istDayStart(days[days.length - 1]).getTime() + 86_400_000);
  return {
    booked: orders ? sum(orders) : "unavailable",
    net: receipts && refunds ? sum(receipts) - sum(refunds) : "unavailable",
    orders: orders ? orders.length : "unavailable",
    aov: orders ? (orders.length ? Math.round(sum(orders) / orders.length) : null) : "unavailable",
    refunds: refunds ? sum(refunds) : "unavailable",
    tickets: facts.tickets ? facts.tickets.filter((t) => openAt(t, close)).length : "unavailable",
  };
}

export const isMoney = (key: MetricKey) => METRICS.some((m) => m.key === key && m.money);

export function showValue(key: MetricKey, value: Value): string {
  if (value === "unavailable") return "Unavailable";
  if (value === null) return "—";
  return isMoney(key) ? formatInr(value) : value.toLocaleString("en-IN");
}

/** "↑ 25% vs ₹4,000". With a previous value of zero there is no percentage, only the amount. */
export function change(key: MetricKey, now: Value, before: Value): string {
  if (now === "unavailable" || before === "unavailable") return "Comparison unavailable";
  if (now === null || before === null) return "No orders to compare";
  const difference = now - before;
  if (difference === 0) return `No change vs ${showValue(key, before)}`;
  const arrow = difference > 0 ? "↑" : "↓";
  const percent = Math.round((Math.abs(difference) / Math.abs(before)) * 1000) / 10;
  const size = before === 0 ? showValue(key, Math.abs(difference)) : percent === 0 ? "under 0.1%" : `${percent}%`;
  return `${arrow} ${size} vs ${showValue(key, before)}`;
}

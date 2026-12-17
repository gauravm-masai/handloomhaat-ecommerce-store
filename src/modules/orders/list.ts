// Plain rules for the My Orders list: which orders a search and its filters keep,
// and which page of them to show. No database, so they are tested directly.

import type { Stage } from "@/modules/fulfilment/rules";

export const ORDERS_PER_PAGE = 8;
export const STATUS_FILTERS = ["all", "active", "delivered", "cancelled"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export type ListedOrder = {
  id: string;
  /** "HH-000123" */
  number: string;
  stage: Stage;
  /** The calendar day the order was confirmed in India, as YYYY-MM-DD. */
  placedOn: string;
  placedLabel: string;
  itemCount: number;
  totalPaise: number;
  /** The names of its products, for searching. */
  names: string[];
  thumbs: { url: string; name: string }[];
};

export type OrderQuery = { q: string; status: StatusFilter; from: string; to: string; page: number };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** Reads the address bar. Anything unexpected falls back to "no filter". */
export function readOrderQuery(raw: Record<string, string | string[] | undefined>): OrderQuery {
  const status = one(raw.status);
  const page = Number.parseInt(one(raw.page), 10);
  return {
    q: one(raw.q).trim().slice(0, 60),
    status: (STATUS_FILTERS as readonly string[]).includes(status) ? (status as StatusFilter) : "all",
    from: DAY.test(one(raw.from)) ? one(raw.from) : "",
    to: DAY.test(one(raw.to)) ? one(raw.to) : "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export const statusOf = (stage: Stage): Exclude<StatusFilter, "all"> => (stage === "DELIVERED" ? "delivered" : stage === "CANCELLED" ? "cancelled" : "active");

const digits = (s: string) => s.replace(/\D/g, "");

/** Keeps the orders that match the words (order number or product name), the status and the dates. */
export function filterOrders(rows: ListedOrder[], query: OrderQuery): ListedOrder[] {
  const words = query.q.toLowerCase();
  const wanted = digits(query.q);
  return rows.filter((o) => {
    if (query.status !== "all" && statusOf(o.stage) !== query.status) return false;
    if (query.from && o.placedOn < query.from) return false;
    if (query.to && o.placedOn > query.to) return false;
    if (!words) return true;
    // "HH-000123", "123" and "000123" all find order 123; a bare number must not match every name with a digit in it.
    const byNumber = o.number.toLowerCase().includes(words) || (wanted.length > 0 && digits(o.number).includes(wanted) && /^[\d\s-]*(hh)?[\d\s-]*$/i.test(query.q));
    return byNumber || o.names.some((n) => n.toLowerCase().includes(words));
  });
}

/** One page of a list, with the page number made valid. */
export function paginate<T>(rows: T[], page: number, size = ORDERS_PER_PAGE) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages, total: rows.length };
}

/** The address for a page of the list, keeping only the filters that are set. */
export function orderListHref(query: OrderQuery, page: number): string {
  const p = new URLSearchParams();
  if (query.q) p.set("q", query.q);
  if (query.status !== "all") p.set("status", query.status);
  if (query.from) p.set("from", query.from);
  if (query.to) p.set("to", query.to);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/account/orders?${s}` : "/account/orders";
}

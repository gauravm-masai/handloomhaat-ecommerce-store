// Plain rules for how the Returns page sorts and filters the shopper's delivered lines. No database.

export const ELIGIBILITY_FILTERS = ["all", "eligible", "requested", "expired"] as const;
export const REFUND_FILTERS = ["all", "none", "pending", "completed", "declined"] as const;
export type Eligibility = Exclude<(typeof ELIGIBILITY_FILTERS)[number], "all">;
export type EligibilityFilter = (typeof ELIGIBILITY_FILTERS)[number];
export type RefundFilter = (typeof REFUND_FILTERS)[number];

export type ReturnsQuery = { show: EligibilityFilter; refund: RefundFilter };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export function readReturnsQuery(raw: Record<string, string | string[] | undefined>): ReturnsQuery {
  const show = one(raw.show);
  const refund = one(raw.refund);
  return {
    show: (ELIGIBILITY_FILTERS as readonly string[]).includes(show) ? (show as EligibilityFilter) : "all",
    refund: (REFUND_FILTERS as readonly string[]).includes(refund) ? (refund as RefundFilter) : "all",
  };
}

type LineFacts = { block: string | null; request: { refund: { status: string } | null } | null };

/** A line with a request is "requested"; otherwise inside the 7 days it is "eligible"; otherwise (window closed, or cancelled) "expired". */
export const eligibilityOf = (l: LineFacts): Eligibility => (l.request ? "requested" : l.block === null ? "eligible" : "expired");

/** Where the refund stands, for the filter. A line with no refund on record is "none". */
export function refundStateOf(l: LineFacts): Exclude<RefundFilter, "all"> {
  const status = l.request?.refund?.status;
  if (!status) return "none";
  return status === "COMPLETED" ? "completed" : status === "DECLINED" ? "declined" : "pending";
}

export function filterReturnLines<T extends LineFacts>(lines: T[], q: ReturnsQuery): T[] {
  return lines.filter((l) => (q.show === "all" || eligibilityOf(l) === q.show) && (q.refund === "all" || refundStateOf(l) === q.refund));
}

export type OrderGroup<T> = { orderId: string; orderNumber: string; deliveredLabel: string; buckets: Record<Eligibility, T[]> };

/** Lines grouped under their order, keeping the order the lines came in (newest order first), each split into its three buckets. */
export function groupByOrder<T extends LineFacts & { orderId: string; orderNumber: string; deliveredLabel: string }>(lines: T[]): OrderGroup<T>[] {
  const groups = new Map<string, OrderGroup<T>>();
  for (const l of lines) {
    const g = groups.get(l.orderId) ?? { orderId: l.orderId, orderNumber: l.orderNumber, deliveredLabel: l.deliveredLabel, buckets: { eligible: [], requested: [], expired: [] } };
    g.buckets[eligibilityOf(l)].push(l);
    groups.set(l.orderId, g);
  }
  return [...groups.values()];
}

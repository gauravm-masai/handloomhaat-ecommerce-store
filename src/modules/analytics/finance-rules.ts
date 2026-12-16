// Payments and refunds for the Business Owner (PRD-08 J08). Pure, so they are
// tested without a database. Money is paise.
import { PAYMENT_METHODS, type Method } from "@/modules/checkout/contracts";

export const REFUND_STATES = [
  ["REQUESTED", "Requested"],
  ["PENDING_REVIEW", "Pending review"],
  ["PROCESSING", "Processing"],
  ["DECLINED", "Declined"],
  ["COMPLETED", "Completed"],
] as const;
export type RefundState = (typeof REFUND_STATES)[number][0];

export type RefundRecord = {
  status: RefundState;
  paise: number;
  createdAt: Date;
  /** The latest approval or decline. */
  reviewedAt: Date | null;
  attempts: { outcome: "SUCCESS" | "FAILURE"; at: Date }[];
};

/**
 * Where a request stood at an instant, and since when if it had ended. A failed
 * payout puts it back to pending review. Null when it did not exist yet.
 */
export function refundAt(refund: RefundRecord, close: Date): { state: RefundState; endedAt: Date | null } | null {
  if (refund.createdAt >= close) return null;
  const paid = refund.attempts.find((a) => a.outcome === "SUCCESS" && a.at < close);
  if (paid) return { state: "COMPLETED", endedAt: paid.at };
  const reviewed = refund.reviewedAt && refund.reviewedAt < close ? refund.reviewedAt : null;
  if (refund.status === "DECLINED") return reviewed ? { state: "DECLINED", endedAt: reviewed } : { state: "PENDING_REVIEW", endedAt: null };
  if (refund.status === "REQUESTED") return { state: "REQUESTED", endedAt: null };
  const failedSince = refund.attempts.some((a) => a.outcome === "FAILURE" && a.at < close && (!reviewed || a.at >= reviewed));
  return { state: reviewed && !failedSince ? "PROCESSING" : "PENDING_REVIEW", endedAt: null };
}

export type Tally = { count: number; paise: number };
const tally = (amounts: number[]): Tally => ({ count: amounts.length, paise: amounts.reduce((sum, p) => sum + p, 0) });

/** Open requests are counted as they stood at the close; declined and completed only if that happened in the period. */
export function refundSummary(refunds: RefundRecord[], start: Date, close: Date) {
  const stood = refunds.flatMap((r) => {
    const at = refundAt(r, close);
    return at && (!at.endedAt || at.endedAt >= start) ? [{ state: at.state, paise: r.paise }] : [];
  });
  return REFUND_STATES.map(([state, label]) => ({ state, label, ...tally(stood.filter((r) => r.state === state).map((r) => r.paise)) }));
}

export type Try = { method: Method; paise: number; outcome: "SUCCESS" | "FAILURE"; verified: boolean };

/** Every try counts; money is collected only on a verified success. */
export function paymentSummary(tries: Try[]) {
  return PAYMENT_METHODS.map((method) => {
    const mine = tries.filter((t) => t.method === method);
    const success = mine.filter((t) => t.outcome === "SUCCESS");
    return {
      method,
      successful: success.length,
      failed: mine.length - success.length,
      collectedPaise: tally(success.filter((t) => t.verified).map((t) => t.paise)).paise,
      unmatched: tally(success.filter((t) => !t.verified).map((t) => t.paise)),
    };
  });
}

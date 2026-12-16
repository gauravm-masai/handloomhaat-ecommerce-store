// Finance rules as plain functions, so they can be tested without a database.

/** The reference people quote for a refund request, for example RF-3F9A21C4. */
export const refundCode = (id: string) => `RF-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

/** "RF-3f9a21c4" or "rf3f9a" → the start of the request's ID. Null when the words are not a refund reference. */
export const refundIdStart = (text: string) => /^RF-?([0-9a-f]{1,8})$/i.exec(text.trim())?.[1].toLowerCase() ?? null;

export const PAYMENT_STATES = ["VERIFIED", "MISMATCH", "FAILED"] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];

/**
 * A successful payment is verified only when it has an order and an invoice and
 * all three amounts agree. The Mismatch filter in records.ts asks the same
 * question in SQL, so change both together.
 */
export function verifyPayment(payment: {
  outcome: "SUCCESS" | "FAILURE";
  amountPaise: number;
  order: { totalPaise: number; invoiceTotalPaise: number | null } | null;
}): { state: PaymentState; reason: string } {
  if (payment.outcome === "FAILURE") return { state: "FAILED", reason: "Nothing was taken" };
  const mismatch = (reason: string) => ({ state: "MISMATCH" as const, reason });
  if (!payment.order) return mismatch("Paid, but no order was placed");
  if (payment.order.totalPaise !== payment.amountPaise) return mismatch("Amount differs from the order total");
  if (payment.order.invoiceTotalPaise === null) return mismatch("The order has no invoice");
  if (payment.order.invoiceTotalPaise !== payment.amountPaise) return mismatch("Amount differs from the invoice total");
  return { state: "VERIFIED", reason: "Matches the order and invoice" };
}

export type Claim = { status: "REQUESTED" | "PENDING_REVIEW" | "PROCESSING" | "COMPLETED" | "DECLINED"; paise: number; current: boolean };

/**
 * One source of money for one order line: what was paid, what has gone back, what
 * is held by a refund being processed, what other requests still ask for and what
 * this request asks for. Only completed and processing amounts reduce what is left.
 */
export function balance(paidPaise: number, claims: Claim[]) {
  const sum = (test: (c: Claim) => boolean) => claims.filter(test).reduce((total, c) => total + c.paise, 0);
  const refunded = sum((c) => c.status === "COMPLETED");
  const reserved = sum((c) => c.status === "PROCESSING");
  return {
    paid: paidPaise,
    refunded,
    reserved,
    otherRequests: sum((c) => !c.current && (c.status === "REQUESTED" || c.status === "PENDING_REVIEW")),
    thisRequest: sum((c) => c.current),
    left: paidPaise - refunded - reserved,
  };
}
export type Balance = ReturnType<typeof balance>;

/** The reference for one payout try. A retry after a failure gets the next number, so a late answer is not mistaken for it. */
export const payoutReference = (refundId: string, triesSoFar: number) => `REV-${refundCode(refundId).slice(3)}-${triesSoFar + 1}`;

// The return and exchange rules as plain functions, so they can be tested without a database.

export const RETURN_WINDOW_DAYS = 7;
export const MAX_EVIDENCE_BYTES = 3 * 1024 * 1024;

export const REASONS = ["DAMAGED", "DEFECTIVE", "WRONG_ITEM", "FIT_PREFERENCE"] as const;
export type Reason = (typeof REASONS)[number];
export const REMEDIES = ["REFUND", "EXCHANGE"] as const;

/** A made-to-order piece qualifies only for damage, a defect or the wrong item. */
export const reasonsFor = (customised: boolean): readonly Reason[] => (customised ? REASONS.filter((r) => r !== "FIT_PREFERENCE") : REASONS);

/**
 * Late claims and claims on made-to-order pieces wait for a Human Customer Support
 * Executive before any pickup (PRD-06: disputed or late claims go to a human).
 */
export const needsReview = (customised: boolean, late: boolean) => customised || late;

/**
 * The money collected for a line. A replacement order is paid nothing: what was
 * paid for the original is carried as its credit, and is still the customer's.
 */
export const collectedPaise = (line: { paidPaise: bigint; exchangeCreditPaise: bigint }) => line.paidPaise + line.exchangeCreditPaise;

/** A photo is needed to show damage or a wrong item. */
export const needsEvidence = (reason: Reason) => reason === "DAMAGED" || reason === "WRONG_ITEM";

const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dayNumber = (d: Date) => Math.floor(Date.parse(`${IST_DAY.format(d)}T00:00:00Z`) / 86_400_000);

/** Whole calendar days (India time) from delivery to now. Delivered at 11:58 pm and asked at 12:02 am is one day. */
export const daysSinceDelivery = (delivered: Date, now: Date) => dayNumber(now) - dayNumber(delivered);

/** Seven calendar days after delivery, counting both ends: day 7 is allowed, day 8 is not. */
export const withinWindow = (delivered: Date, now: Date) => {
  const days = daysSinceDelivery(delivered, now);
  return days >= 0 && days <= RETURN_WINDOW_DAYS;
};

/** The last day a request is accepted, as an instant inside that day (noon India time). */
export const lastEligibleDay = (delivered: Date) => new Date((dayNumber(delivered) + RETURN_WINDOW_DAYS) * 86_400_000 + 6.5 * 3_600_000);

export type ReturnBlock = "NOT_DELIVERED" | "CANCELLED" | "WINDOW_CLOSED" | "ACTIVE";

export function returnBlock(
  input: { delivered: Date | null; cancelled: boolean; hasRequest: boolean },
  now: Date,
): ReturnBlock | null {
  if (input.hasRequest) return "ACTIVE";
  if (input.cancelled) return "CANCELLED";
  if (!input.delivered) return "NOT_DELIVERED";
  return withinWindow(input.delivered, now) ? null : "WINDOW_CLOSED";
}

/** What a picture really is, from its first bytes. The name and the browser's claim are not trusted. */
export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const at = (i: number) => bytes[i];
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(at(0), at(1), at(2), at(3)) === "RIFF" && String.fromCharCode(at(8), at(9), at(10), at(11)) === "WEBP") return "image/webp";
  return null;
}

/** The shopper-facing request code, for example RET-3F9A21. */
export const requestCode = (id: string) => `RET-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

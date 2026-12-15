// Membership rules as pure functions: values in, values out, no database and no
// clock of their own (PRD-05 J05 to J07, agreed rules A and B). Every rate comes
// in as configuration, so nothing here is a demo shortcut.

export type Tier = "SILVER" | "GOLD" | "PLATINUM";

export type LoyaltyConfig = {
  /** Qualifying spend in a calendar year that makes a member Gold, in paise. */
  goldSpendPaise: number;
  platinumSpendPaise: number;
  /** Paise of eligible spend that earn one point (₹100 = 10000). */
  paisePerPoint: number;
  /** What one point is worth at checkout, in paise (₹1 = 100). */
  pointValuePaise: number;
  expiryMonths: number;
  /** How many days before expiry the one reminder is sent. */
  reminderDays: number;
  /** The Diwali issue date as YYYY-MM-DD in India; the Marketing manager sets it. */
  diwaliDate: string;
  giftCouponPaise: number;
};

export const DEFAULT_LOYALTY: LoyaltyConfig = {
  goldSpendPaise: 2_500_000,
  platinumSpendPaise: 10_000_000,
  paisePerPoint: 10_000,
  pointValuePaise: 100,
  expiryMonths: 12,
  reminderDays: 30,
  diwaliDate: "2026-11-08",
  giftCouponPaise: 1_500_000,
};

export const TIERS: Tier[] = ["SILVER", "GOLD", "PLATINUM"];
export const tierRank = (tier: Tier) => TIERS.indexOf(tier);

export function tierForSpend(spendPaise: number, config: LoyaltyConfig): Tier {
  if (spendPaise >= config.platinumSpendPaise) return "PLATINUM";
  if (spendPaise >= config.goldSpendPaise) return "GOLD";
  return "SILVER";
}

export type TierProgress = { tier: Tier; next: Tier | null; nextAtPaise: number | null; remainingPaise: number };

/** The tier reached, the next one and how far away it is. A spend one paise below a threshold is still below it. */
export function tierProgress(spendPaise: number, config: LoyaltyConfig): TierProgress {
  const tier = tierForSpend(spendPaise, config);
  if (tier === "PLATINUM") return { tier, next: null, nextAtPaise: null, remainingPaise: 0 };
  const next: Tier = tier === "SILVER" ? "GOLD" : "PLATINUM";
  const nextAtPaise = next === "GOLD" ? config.goldSpendPaise : config.platinumSpendPaise;
  return { tier, next, nextAtPaise, remainingPaise: nextAtPaise - spendPaise };
}

/** Whole points for an eligible amount, rounded half up: ₹149.99 earns 1, ₹150 earns 2. */
export function pointsFor(eligiblePaise: number, config: LoyaltyConfig): number {
  if (eligiblePaise <= 0) return 0;
  return Math.floor((eligiblePaise + config.paisePerPoint / 2) / config.paisePerPoint);
}

// ─────────────────────────────── Time ───────────────────────────────

const IST_OFFSET_MS = 330 * 60_000;

const istParts = (instant: Date) => {
  const shifted = new Date(instant.getTime() + IST_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth(), day: shifted.getUTCDate() };
};

/** The calendar year in India that contains the instant. Membership years follow it, not UTC. */
export const istYear = (instant: Date) => istParts(instant).year;

/** The instants a calendar year in India starts and ends: 00:00 on 1 January up to, not including, the next 1 January. */
export function istYearRange(year: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, 0, 1) - IST_OFFSET_MS),
    end: new Date(Date.UTC(year + 1, 0, 1) - IST_OFFSET_MS),
  };
}

/** The same day of the month some months later, or the last day of a shorter month. */
export function addMonths(instant: Date, months: number): Date {
  const result = new Date(instant.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * When the Diwali gift coupon ends: 31 December of the issue year, or 30 days
 * after it was issued if that is later. A calendar date in India, last day inclusive.
 */
export function giftCouponExpiry(issuedAt: Date): string {
  const { year } = istParts(issuedAt);
  const thirtyDays = istParts(new Date(issuedAt.getTime() + 30 * 86_400_000));
  const yearEnd = `${year}-12-31`;
  const later = `${thirtyDays.year}-${pad(thirtyDays.month + 1)}-${pad(thirtyDays.day)}`;
  return later > yearEnd ? later : yearEnd;
}

/** The instant a coupon whose last day is `expiresOn` (YYYY-MM-DD) stops working: the end of that day in India. */
export const couponEndsAt = (expiresOn: string): Date => new Date(new Date(`${expiresOn}T00:00:00Z`).getTime() + 86_400_000 - IST_OFFSET_MS);

/** The instant the Diwali issue date begins in India. */
export const diwaliStartsAt = (diwaliDate: string): Date => new Date(new Date(`${diwaliDate}T00:00:00Z`).getTime() - IST_OFFSET_MS);

// ───────────────────────────── Points lots ──────────────────────────

export type LedgerEntry = {
  id: string;
  kind: "EARN" | "REDEEM" | "RESTORE" | "REVERSE" | "ADJUST" | "EXPIRE";
  points: number;
  sourceLotId: string | null;
  expiresAt: Date | null;
  createdAt: Date;
};

export type Lot = { id: string; expiresAt: Date; remaining: number; expired: boolean };

/**
 * Each earning (or credit adjustment) opens a lot with its own expiry. Spending,
 * restoring, reversing and expiring all name the lot they act on, so the
 * balance of a lot is its own points plus whatever refers to it.
 */
export function lotsOf(entries: LedgerEntry[], now: Date): Lot[] {
  const refs = new Map<string, number>();
  for (const e of entries) if (e.sourceLotId) refs.set(e.sourceLotId, (refs.get(e.sourceLotId) ?? 0) + e.points);
  return entries
    .filter((e) => e.sourceLotId === null && e.points > 0 && e.expiresAt !== null)
    .map((e) => ({ id: e.id, expiresAt: e.expiresAt as Date, remaining: e.points + (refs.get(e.id) ?? 0), expired: (e.expiresAt as Date).getTime() <= now.getTime() }))
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime() || a.id.localeCompare(b.id));
}

/**
 * Points that can be spent now. Expired lots drop out, but a shortfall (earnings
 * reversed after they were spent) is carried: it reduces what is available and
 * blocks redemption until later earnings make the balance positive again.
 */
export function availablePoints(lots: Lot[]): number {
  return lots.reduce((sum, lot) => sum + (lot.expired ? Math.min(0, lot.remaining) : lot.remaining), 0);
}

export type LotUse = { lotId: string; points: number };

/** Spends from the lots that expire first. Null when more is asked than is available. */
export function allocateRedemption(lots: Lot[], points: number): LotUse[] | null {
  if (points <= 0) return [];
  if (points > availablePoints(lots)) return null;
  const uses: LotUse[] = [];
  let left = points;
  for (const lot of lots) {
    if (left === 0) break;
    if (lot.expired || lot.remaining <= 0) continue;
    const take = Math.min(left, lot.remaining);
    uses.push({ lotId: lot.id, points: take });
    left -= take;
  }
  return left === 0 ? uses : null;
}

/** The soonest expiry among lots that still hold points. */
export function nextExpiry(lots: Lot[]): { at: Date; points: number } | null {
  const live = lots.filter((l) => !l.expired && l.remaining > 0);
  if (live.length === 0) return null;
  const at = live[0].expiresAt;
  return { at, points: live.filter((l) => l.expiresAt.getTime() === at.getTime()).reduce((sum, l) => sum + l.remaining, 0) };
}

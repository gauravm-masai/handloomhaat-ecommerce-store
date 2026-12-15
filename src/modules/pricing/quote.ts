// One pure price function for the product page, the cart and checkout
// (LLD section 6). Money is whole paise. Percentage fees are rounded half up
// to a whole rupee. The percentages and days are settings, never typed here
// by components; the defaults below only apply until a setting exists.

export type PricingPolicy = {
  /** Smallest blouse stitching fee, in paise. */
  stitchingMinPaise: number;
  /** Stitching as basis points of the base price (1000 = 10%). */
  stitchingBps: number;
  /** Custom colour as basis points of the base price (2500 = 25%). */
  customColourBps: number;
  baseDays: number;
  stitchingDays: number;
  customColourDays: number;
};

export const DEFAULT_POLICY: PricingPolicy = {
  stitchingMinPaise: 79_900,
  stitchingBps: 1000,
  customColourBps: 2500,
  baseDays: 5,
  stitchingDays: 7,
  customColourDays: 15,
};

export type Configuration = { stitching: boolean; customColour: boolean };

export type Quote = {
  basePaise: number;
  stitchingPaise: number;
  customColourPaise: number;
  totalPaise: number;
  /** Calendar days from the order to delivery. */
  days: number;
};

/** ((B x R + 500000) div 1000000) x 100: R basis points of B paise, rounded half up to the rupee. */
export function percentOfBase(basePaise: number, bps: number): number {
  return Math.floor((basePaise * bps + 500_000) / 1_000_000) * 100;
}

export function quote(basePaise: number, config: Configuration, policy: PricingPolicy = DEFAULT_POLICY): Quote {
  const stitchingPaise = config.stitching
    ? Math.max(policy.stitchingMinPaise, percentOfBase(basePaise, policy.stitchingBps))
    : 0;
  const customColourPaise = config.customColour ? percentOfBase(basePaise, policy.customColourBps) : 0;
  return {
    basePaise,
    stitchingPaise,
    customColourPaise,
    totalPaise: basePaise + stitchingPaise + customColourPaise,
    days:
      policy.baseDays +
      (config.stitching ? policy.stitchingDays : 0) +
      (config.customColour ? policy.customColourDays : 0),
  };
}

const DAY_MS = 86_400_000;
const IST = "Asia/Kolkata";

/** The delivery date as a calendar date in India, such as "21 December". India has no daylight saving. */
export function promisedDate(from: Date, days: number): { iso: string; label: string } {
  const due = new Date(from.getTime() + days * DAY_MS);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(due);
  const label = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "long" }).format(due);
  return { iso: parts, label };
}

/** An Indian PIN code: six digits, not starting with zero. */
export const isIndianPin = (value: string) => /^[1-9]\d{5}$/.test(value.trim());

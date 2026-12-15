import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOYALTY as cfg,
  addMonths,
  allocateRedemption,
  availablePoints,
  couponEndsAt,
  giftCouponExpiry,
  istYear,
  istYearRange,
  lotsOf,
  nextExpiry,
  pointsFor,
  tierForSpend,
  tierProgress,
  type LedgerEntry,
} from "@/modules/loyalty/rules";

const at = (iso: string) => new Date(iso);

describe("tiers", () => {
  it("changes exactly at ₹25,000 and ₹1,00,000, and one paise below stays below", () => {
    expect(tierForSpend(0, cfg)).toBe("SILVER");
    expect(tierForSpend(2_499_999, cfg)).toBe("SILVER");
    expect(tierForSpend(2_500_000, cfg)).toBe("GOLD");
    expect(tierForSpend(9_999_999, cfg)).toBe("GOLD");
    expect(tierForSpend(10_000_000, cfg)).toBe("PLATINUM");
  });

  it("reports the next tier and how far away it is", () => {
    expect(tierProgress(1_740_000, cfg)).toEqual({ tier: "SILVER", next: "GOLD", nextAtPaise: 2_500_000, remainingPaise: 760_000 });
    expect(tierProgress(6_240_000, cfg)).toMatchObject({ tier: "GOLD", next: "PLATINUM", remainingPaise: 3_760_000 });
    expect(tierProgress(12_500_000, cfg)).toEqual({ tier: "PLATINUM", next: null, nextAtPaise: null, remainingPaise: 0 });
  });
});

describe("earning", () => {
  it("is one point per ₹100, rounded to the nearest whole point", () => {
    expect(pointsFor(0, cfg)).toBe(0);
    expect(pointsFor(4_999, cfg)).toBe(0);
    expect(pointsFor(5_000, cfg)).toBe(1); // ₹50 is half a point and rounds up
    expect(pointsFor(14_999, cfg)).toBe(1);
    expect(pointsFor(15_000, cfg)).toBe(2);
    expect(pointsFor(1_490_000, cfg)).toBe(149);
    expect(pointsFor(-5, cfg)).toBe(0);
  });
});

describe("India calendar year", () => {
  it("follows India, not UTC, so 1 January starts at 18:30 UTC on 31 December", () => {
    expect(istYear(at("2026-12-31T18:29:59Z"))).toBe(2026);
    expect(istYear(at("2026-12-31T18:30:00Z"))).toBe(2027);
    const { start, end } = istYearRange(2027);
    expect(start.toISOString()).toBe("2026-12-31T18:30:00.000Z");
    expect(end.toISOString()).toBe("2027-12-31T18:30:00.000Z");
  });

  it("adds months and keeps to the last day of a shorter month", () => {
    expect(addMonths(at("2026-01-05T00:00:00Z"), 12).toISOString()).toBe("2027-01-05T00:00:00.000Z");
    expect(addMonths(at("2026-03-31T10:00:00Z"), 12).toISOString()).toBe("2027-03-31T10:00:00.000Z");
    expect(addMonths(at("2028-02-29T10:00:00Z"), 12).toISOString()).toBe("2029-02-28T10:00:00.000Z");
  });
});

describe("Diwali gift coupon expiry", () => {
  it("is 31 December, or 30 days after issue if that is later", () => {
    expect(giftCouponExpiry(at("2026-11-08T04:00:00Z"))).toBe("2026-12-31"); // 30 days is 8 December
    expect(giftCouponExpiry(at("2026-12-16T06:00:00Z"))).toBe("2027-01-15"); // issued late: 30 days wins
    expect(giftCouponExpiry(at("2026-12-01T06:00:00Z"))).toBe("2026-12-31");
  });

  it("works until the end of its last day in India", () => {
    expect(couponEndsAt("2026-12-31").toISOString()).toBe("2026-12-31T18:30:00.000Z");
  });
});

describe("points lots", () => {
  const entry = (e: Partial<LedgerEntry> & Pick<LedgerEntry, "id" | "kind" | "points">): LedgerEntry => ({ sourceLotId: null, expiresAt: null, createdAt: at("2026-01-01T00:00:00Z"), ...e });
  const now = at("2026-06-01T00:00:00Z");

  it("takes from the lot that expires first and leaves the rest", () => {
    const ledger = [
      entry({ id: "late", kind: "EARN", points: 100, expiresAt: at("2027-03-01T00:00:00Z") }),
      entry({ id: "early", kind: "EARN", points: 50, expiresAt: at("2026-12-01T00:00:00Z") }),
    ];
    const lots = lotsOf(ledger, now);
    expect(lots.map((l) => l.id)).toEqual(["early", "late"]);
    expect(availablePoints(lots)).toBe(150);
    expect(allocateRedemption(lots, 60)).toEqual([
      { lotId: "early", points: 50 },
      { lotId: "late", points: 10 },
    ]);
    expect(allocateRedemption(lots, 151)).toBeNull();
    expect(nextExpiry(lots)).toEqual({ at: at("2026-12-01T00:00:00Z"), points: 50 });
  });

  it("drops an expired lot but keeps what is used from a live one", () => {
    const ledger = [
      entry({ id: "old", kind: "EARN", points: 40, expiresAt: at("2026-05-01T00:00:00Z") }),
      entry({ id: "new", kind: "EARN", points: 100, expiresAt: at("2027-05-01T00:00:00Z") }),
      entry({ id: "r1", kind: "REDEEM", points: -30, sourceLotId: "new" }),
    ];
    const lots = lotsOf(ledger, now);
    expect(availablePoints(lots)).toBe(70);
    expect(allocateRedemption(lots, 70)).toEqual([{ lotId: "new", points: 70 }]);
  });

  it("carries a shortfall: reversed earnings that were already spent block redemption", () => {
    const ledger = [
      entry({ id: "lot", kind: "EARN", points: 100, expiresAt: at("2027-05-01T00:00:00Z") }),
      entry({ id: "spend", kind: "REDEEM", points: -100, sourceLotId: "lot" }),
      entry({ id: "rev", kind: "REVERSE", points: -100, sourceLotId: "lot" }),
      entry({ id: "next", kind: "EARN", points: 30, expiresAt: at("2027-06-01T00:00:00Z") }),
    ];
    const lots = lotsOf(ledger, now);
    expect(availablePoints(lots)).toBe(-70);
    expect(allocateRedemption(lots, 1)).toBeNull();
  });

  it("gives points back to a lot only through the lot it came from", () => {
    const ledger = [
      entry({ id: "lot", kind: "EARN", points: 100, expiresAt: at("2027-05-01T00:00:00Z") }),
      entry({ id: "spend", kind: "REDEEM", points: -60, sourceLotId: "lot" }),
      entry({ id: "back", kind: "RESTORE", points: 60, sourceLotId: "lot" }),
    ];
    expect(availablePoints(lotsOf(ledger, now))).toBe(100);
  });
});

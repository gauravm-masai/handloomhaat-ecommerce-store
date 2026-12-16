import { describe, expect, it } from "vitest";
import { change, type Facts, showValue, valuesFor } from "@/modules/analytics/metrics";
import { daysIn, periodParams, resolvePeriod } from "@/modules/analytics/period";

const TODAY = "2026-12-16";
const at = (value: string) => new Date(`${value}+05:30`);
const facts = (over: Partial<Facts> = {}): Facts => ({ orders: [], receipts: [], refunds: [], tickets: [], ...over });

describe("reporting period", () => {
  it("is the last 30 complete days against the 30 before", () => {
    const period = resolvePeriod({}, TODAY);
    expect(period).toMatchObject({ from: "2026-11-16", to: "2026-12-15", previous: { from: "2026-10-17", to: "2026-11-15" }, live: false, preset: 30 });
    expect(daysIn(period)).toHaveLength(30);
    expect(periodParams(period)).toEqual({});
  });

  it("offers 7 days and a live today", () => {
    expect(resolvePeriod({ days: "7" }, TODAY)).toMatchObject({ from: "2026-12-09", to: "2026-12-15", previous: { from: "2026-12-02", to: "2026-12-08" } });
    expect(resolvePeriod({ days: "0" }, TODAY)).toMatchObject({ from: TODAY, to: TODAY, previous: { from: "2026-12-15", to: "2026-12-15" }, live: true });
  });

  it("compares custom dates with a period of equal length and keeps them in the address", () => {
    const period = resolvePeriod({ from: "2026-12-01", to: "2026-12-03" }, TODAY);
    expect(period.previous).toEqual({ from: "2026-11-28", to: "2026-11-30" });
    expect(periodParams(period)).toEqual({ from: "2026-12-01", to: "2026-12-03" });
  });

  it.each([
    [{ from: "2026-12-05", to: "2026-12-01" }, "reversed"],
    [{ from: "2026-12-01", to: "2026-12-17" }, "future"],
    [{ from: "2025-01-01", to: "2026-12-01" }, "long"],
    [{ from: "2026-02-31", to: "2026-12-01" }, "incomplete"],
    [{ from: "2026-12-01" }, "incomplete"],
  ])("refuses %o as %s and shows the last 30 days", (query, problem) => {
    expect(resolvePeriod(query, TODAY)).toMatchObject({ problem, from: "2026-11-16", to: "2026-12-15" });
  });
});

describe("headline figures", () => {
  const days = ["2026-12-01", "2026-12-02"];

  it("books ₹2,000 and ₹4,000 as two orders averaging ₹3,000; a later refund leaves the booking alone", () => {
    const data = facts({
      orders: [{ at: at("2026-12-01T10:00"), paise: 200_000 }, { at: at("2026-12-02T23:59"), paise: 400_000 }],
      receipts: [{ at: at("2026-12-01T10:00"), paise: 200_000 }, { at: at("2026-12-02T23:59"), paise: 400_000 }],
      refunds: [{ at: at("2026-12-03T00:00"), paise: 50_000 }],
    });
    expect(valuesFor(data, days)).toMatchObject({ booked: 600_000, orders: 2, aov: 300_000, refunds: 0, net: 600_000 });
    // Midnight India time starts the next day, which holds only the refund.
    expect(valuesFor(data, ["2026-12-03"])).toMatchObject({ booked: 0, orders: 0, aov: null, refunds: 50_000, net: -50_000 });
  });

  it("counts tickets open at the close, without seeing a later resolution or reopening", () => {
    const data = facts({
      tickets: [
        {
          createdAt: at("2026-12-01T09:00"),
          changes: [
            { at: at("2026-12-04T09:00"), resolved: false },
            { at: at("2026-12-02T09:00"), resolved: true },
          ],
        },
      ],
    });
    expect(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-04"].map((d) => valuesFor(data, [d]).tickets)).toEqual([0, 1, 0, 1]);
  });

  it("keeps zero, no average and unavailable apart", () => {
    const values = valuesFor(facts({ refunds: null }), days);
    expect(values).toMatchObject({ booked: 0, aov: null, refunds: "unavailable", net: "unavailable" });
    expect([showValue("booked", values.booked), showValue("aov", values.aov), showValue("refunds", values.refunds)]).toEqual(["₹0", "—", "Unavailable"]);
  });

  it("gives no percentage when the previous value is zero", () => {
    expect(change("booked", 600_000, 0)).toBe("↑ ₹6,000 vs ₹0");
    expect(change("aov", 250_753, 250_678)).toBe("↑ under 0.1% vs ₹2,506.78");
    expect(change("orders", 3, 4)).toBe("↓ 25% vs 4");
    expect(change("orders", 0, 0)).toBe("No change vs 0");
    expect(change("aov", 100, null)).toBe("No orders to compare");
    expect(change("net", "unavailable", 0)).toBe("Comparison unavailable");
  });
});

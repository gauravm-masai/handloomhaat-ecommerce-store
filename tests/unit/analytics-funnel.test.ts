import { describe, expect, it } from "vitest";
import { sessions, type Step, summariseFunnel, type Visit } from "@/modules/analytics/funnel-rules";

const from = new Date("2026-03-01T00:00:00+05:30");
const to = new Date("2026-03-02T00:00:00+05:30");
const at = (minutes: number) => new Date(from.getTime() + minutes * 60_000);
const event = (visitorId: string, step: Step, minutes: number): Visit => ({ visitorId, step, at: at(minutes) });
const counts = (events: Visit[]) => summariseFunnel(events, from, to).steps.map((s) => s.sessions);

describe("visits", () => {
  it("end after more than 30 minutes without activity", () => {
    expect(sessions([event("a", "PRODUCT_VIEW", 0), event("a", "CART", 30)])).toHaveLength(1);
    expect(sessions([event("a", "PRODUCT_VIEW", 0), event("a", "CART", 31)])).toHaveLength(2);
    expect(sessions([event("a", "PRODUCT_VIEW", 0), event("b", "PRODUCT_VIEW", 1)])).toHaveLength(2);
  });

  it("show 8% when 8 of 100 product-view visits order", () => {
    const events = Array.from({ length: 100 }, (_, i) => {
      const steps: Step[] = i < 8 ? ["PRODUCT_VIEW", "CART", "CHECKOUT", "CONFIRMATION"] : ["PRODUCT_VIEW"];
      return steps.map((step, n) => event(`v${i}`, step, n));
    }).flat();
    const last = summariseFunnel(events, from, to).steps[3];
    expect([last.sessions, last.percent]).toEqual([8, 8]);
  });

  it("count a repeated step once and take the steps in order", () => {
    expect(counts([event("a", "PRODUCT_VIEW", 0), event("a", "PRODUCT_VIEW", 1), event("a", "CART", 2), event("a", "CART", 3)])).toEqual([1, 1, 0, 0]);
    expect(counts([event("a", "CART", 0), event("a", "CHECKOUT", 1), event("a", "PRODUCT_VIEW", 2)])).toEqual([1, 0, 0, 0]);
  });

  it("belong to the dates they began in", () => {
    const before = [event("a", "PRODUCT_VIEW", -10), event("a", "CART", 5)];
    const across = [event("b", "PRODUCT_VIEW", 24 * 60 - 5), event("b", "CART", 24 * 60 + 5)];
    expect(counts([...before, ...across])).toEqual([1, 1, 0, 0]);
  });

  it("count an order for a feature only when it follows in the same visit", () => {
    const events = [
      event("a", "STYLIST", 0), event("a", "TRY_ON", 1), event("a", "CONFIRMATION", 2),
      event("b", "CONFIRMATION", 0), event("b", "STYLIST", 1),
      event("c", "TRY_ON", 0), event("c", "CONFIRMATION", 90),
    ];
    const found = summariseFunnel(events, from, to);
    expect(found.stylist).toEqual({ sessions: 2, ordered: 1 });
    expect(found.tryOn).toEqual({ sessions: 2, ordered: 1 });
  });

  it("have no percentage when nobody viewed a product", () => {
    expect(summariseFunnel([], from, to).steps[0]).toEqual({ step: "PRODUCT_VIEW", sessions: 0, percent: null });
  });
});

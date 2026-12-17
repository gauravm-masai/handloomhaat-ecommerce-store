import { describe, expect, it } from "vitest";
import { production } from "@/modules/analytics/artisans-rules";

const close = new Date("2026-12-11T00:00:00+05:30");
const job = (due: string, readyAt: string | null = null, weaverId = "m1") => ({ weaverId, maker: "Meena", due, readyAt: readyAt ? new Date(readyAt) : null });

describe("artisan production", () => {
  it("splits each weaver's jobs as they stood at the close", () => {
    const report = production(
      [
        job("2026-12-05", "2026-12-04T10:00:00+05:30"),
        job("2026-12-05", "2026-12-12T10:00:00+05:30"), // finished after the close
        job("2026-12-10"), // due on the last day, so not yet overdue
        job("2026-12-30"),
      ],
      [{ id: "m1", name: "Meena" }, { id: "m2", name: "Ravi" }],
      close,
      "2026-12-10",
    );
    expect(report.makers).toMatchObject([
      { maker: "Meena", jobs: 4, ready: 1, overdue: 1, inProgress: 2 },
      { maker: "Ravi", jobs: 0, ready: 0, overdue: 0, inProgress: 0 },
    ]);
    expect(report.totals).toEqual({ jobs: 4, ready: 1, overdue: 1, inProgress: 2 });
  });

  it("places each job at the furthest step reached by the close", () => {
    const at = (d: string) => new Date(`${d}T10:00:00+05:30`);
    const w = (extra: object) => ({ ...job("2026-12-05", "2026-12-01T10:00:00+05:30"), promised: "2026-12-08", ...extra });
    const report = production(
      [
        job("2026-12-30"), // being made
        job("2026-12-05"), // overdue
        w({}), // ready
        w({ packedAt: at("2026-12-02") }),
        w({ packedAt: at("2026-12-02"), shippedAt: at("2026-12-03") }),
        w({ packedAt: at("2026-12-02"), shippedAt: at("2026-12-03"), deliveredAt: at("2026-12-12") }), // delivered after the close, so still shipped
      ],
      [{ id: "m1", name: "Meena" }],
      close,
      "2026-12-10",
    );
    expect(Object.fromEntries(report.stages.map((s) => [s.name, s.jobs]))).toEqual({ "Being made": 1, Overdue: 1, "Ready to pack": 1, Packed: 1, Shipped: 2, Delivered: 0 });
  });

  it("measures delivery against the promised date", () => {
    const at = (d: string) => new Date(`${d}T10:00:00+05:30`);
    const d = (promised: string, deliveredAt: string | null) => ({ ...job("2026-12-01", "2026-12-01T10:00:00+05:30"), promised, deliveredAt: deliveredAt ? at(deliveredAt) : null });
    const report = production(
      [d("2026-12-06", "2026-12-06"), d("2026-12-06", "2026-12-08"), d("2026-12-06", "2026-12-07"), d("2026-12-09", null), d("2026-12-10", null), d("2026-12-06", "2026-12-12")],
      [{ id: "m1", name: "Meena" }],
      close,
      "2026-12-10",
    );
    expect(report.deliveryTotals).toEqual({ delivered: 3, onTime: 1, late: 2, openLate: 2, averageDaysLate: 1.5 });
    // Promised on the last day is not late yet; the one delivered after the close is still open and late.
    expect(report.delivery[0]).toMatchObject({ maker: "Meena", delivered: 3, openLate: 2 });
  });
});

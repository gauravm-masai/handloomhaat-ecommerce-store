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
});

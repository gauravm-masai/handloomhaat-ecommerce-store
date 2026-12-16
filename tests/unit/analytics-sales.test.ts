import { describe, expect, it } from "vitest";
import { cancellations, stageAt } from "@/modules/analytics/sales-rules";

const at = (value: string) => new Date(`${value}+05:30`);

describe("sales report rules", () => {
  it("places an order where it stood at the close, ignoring later steps", () => {
    const events = [
      { type: "PACKED", occurredAt: at("2026-12-01T10:00") },
      { type: "SHIPPED", occurredAt: at("2026-12-01T10:00") },
      { type: "DELIVERED", occurredAt: at("2026-12-03T10:00") },
      { type: "PLACED", occurredAt: at("2026-12-01T09:00") },
    ];
    expect(stageAt([], at("2026-12-02T00:00"))).toBe("PLACED");
    expect(stageAt(events, at("2026-12-02T00:00"))).toBe("SHIPPED");
    expect(stageAt(events, at("2026-12-04T00:00"))).toBe("DELIVERED");
  });

  it("counts a cancelled order once and keeps a part cancellation apart", () => {
    const lines = [
      { orderId: "a", paise: 100, wholeOrder: true },
      { orderId: "a", paise: 200, wholeOrder: true },
      { orderId: "b", paise: 50, wholeOrder: false },
    ];
    expect(cancellations(lines)).toEqual({ orders: 2, whole: 1, part: 1, paise: 350 });
    expect(cancellations([])).toEqual({ orders: 0, whole: 0, part: 0, paise: 0 });
  });
});

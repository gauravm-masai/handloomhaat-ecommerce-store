import { describe, expect, it } from "vitest";
import { paymentSummary, refundAt, type RefundRecord, refundSummary } from "@/modules/analytics/finance-rules";

const at = (day: number) => new Date(`2026-12-${String(day).padStart(2, "0")}T12:00:00+05:30`);
const refund = (over: Partial<RefundRecord> = {}): RefundRecord => ({ status: "PENDING_REVIEW", paise: 50_000, createdAt: at(1), reviewedAt: null, attempts: [], ...over });

describe("finance report rules", () => {
  it("follows a refund through a failed payout to completion", () => {
    const paid = refund({ status: "COMPLETED", reviewedAt: at(8), attempts: [{ outcome: "FAILURE", at: at(4) }, { outcome: "SUCCESS", at: at(9) }] });
    expect(refundAt(paid, at(1))).toBeNull();
    expect([2, 5, 9, 10].map((d) => refundAt(paid, new Date(at(d).getTime() + 1))?.state)).toEqual(["PENDING_REVIEW", "PENDING_REVIEW", "COMPLETED", "COMPLETED"]);
    expect(refundAt(refund({ status: "PROCESSING", reviewedAt: at(3) }), at(5))?.state).toBe("PROCESSING");
  });

  it("counts open requests at the close and outcomes only in their period", () => {
    const rows = refundSummary([refund(), refund({ status: "DECLINED", reviewedAt: at(3) }), refund({ status: "REQUESTED" })], at(5), at(10));
    expect(rows.map((r) => r.count)).toEqual([1, 1, 0, 0, 0]);
  });

  it("counts every try but collects only verified successes", () => {
    const [upi, card] = paymentSummary([
      { method: "UPI", paise: 100, outcome: "SUCCESS", verified: true },
      { method: "UPI", paise: 200, outcome: "SUCCESS", verified: false },
      { method: "CARD", paise: 300, outcome: "FAILURE", verified: false },
    ]);
    expect(upi).toMatchObject({ successful: 2, failed: 0, collectedPaise: 100, unmatched: { count: 1, paise: 200 } });
    expect(card).toMatchObject({ successful: 0, failed: 1, collectedPaise: 0 });
  });
});

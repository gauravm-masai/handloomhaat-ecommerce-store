import { FINANCE_FIELDS, shownValue, storedValue } from "@/modules/finance/settings-fields";
import { describe, expect, it } from "vitest";
import { includedTaxPaise } from "@/modules/checkout/tax";
import { balance, refundCode, refundIdStart, verifyPayment, type Claim } from "@/modules/finance/rules";
import { refundShares, type ShareInput, type Unit } from "@/modules/finance/shares";
import { landingPath, workspacesFor } from "@/modules/staff-auth/landing";

const claim = (status: Claim["status"], paise: number, current = false): Claim => ({ status, paise, current });

describe("finance rules", () => {
  it("quote a refund reference that the search can read back", () => {
    const code = refundCode("3f9a21c4-0000-4000-8000-000000000000");
    expect(code).toBe("RF-3F9A21C4");
    expect(refundIdStart(code)).toBe("3f9a21c4");
    expect(refundIdStart("rf3f9a")).toBe("3f9a");
    for (const other of ["RF-", "HH-000123", "T-000001", "RF-zz", "RF-%"]) expect(refundIdStart(other)).toBeNull();
  });

  it("take only completed and processing amounts from what is left", () => {
    const b = balance(200_000, [claim("COMPLETED", 50_000), claim("PROCESSING", 30_000), claim("REQUESTED", 40_000), claim("DECLINED", 90_000), claim("PENDING_REVIEW", 20_000, true)]);
    expect(b).toEqual({ paid: 200_000, refunded: 50_000, reserved: 30_000, otherRequests: 40_000, thisRequest: 20_000, left: 120_000 });
  });

  it("verify a payment only when the order and invoice agree with it", () => {
    const pay = (amountPaise: number, totalPaise: number | null, invoiceTotalPaise: number | null = totalPaise) =>
      verifyPayment({ outcome: "SUCCESS", amountPaise, order: totalPaise === null ? null : { totalPaise, invoiceTotalPaise } }).state;
    expect(pay(100, 100)).toBe("VERIFIED");
    for (const state of [pay(100, null), pay(100, 90), pay(100, 100, null), pay(100, 100, 90)]) expect(state).toBe("MISMATCH");
    expect(verifyPayment({ outcome: "FAILURE", amountPaise: 100, order: null }).state).toBe("FAILED");
  });

  it("show ₹180 of tax inside a ₹1,180 total, adding nothing", () => {
    expect(includedTaxPaise(118_000, 1800)).toBe(18_000);
  });

  const unit = (over: Partial<Unit> = {}): Unit => ({ basePaise: 100_000, stitchingPaise: 0, colourPaise: 0, discountPaise: 0, pointsPaise: 0, couponPaise: 0, ...over });
  const line = (over: Partial<ShareInput> = {}): ShareInput => ({
    units: [unit({ pointsPaise: 5_000 }), unit({ pointsPaise: 5_000 })], collectedPaise: 190_000, ordinals: [1], eligible: [1, 2], claimed: [], claimedMoneyPaise: 0, ...over,
  });

  it("refund ₹950 for one of two ₹1,000 units that shared ₹100 of points", () => {
    expect(refundShares(line())).toEqual({ ok: true, moneyPaise: 95_000, couponPaise: 0, pointsPaise: 5_000 });
  });

  it("include paid customisation and keep the gift coupon share apart from the money", () => {
    const made = unit({ basePaise: 1_200_000, stitchingPaise: 150_000, couponPaise: 300_000 });
    expect(refundShares(line({ units: [made], collectedPaise: 1_050_000, eligible: [1] }))).toEqual({ ok: true, moneyPaise: 1_050_000, couponPaise: 300_000, pointsPaise: 0 });
  });

  it("refuse units not confirmed, already held, repeated or unknown, and amounts that do not add up", () => {
    for (const bad of [line({ eligible: [] }), line({ claimed: [1] }), line({ ordinals: [1, 1] }), line({ ordinals: [3] }), line({ collectedPaise: 200_000 }), line({ claimedMoneyPaise: 100_000 }), line({ units: [] })]) {
      expect(refundShares(bad).ok).toBe(false);
    }
  });

  it("open the refund queue first for the Finance Manager, and nothing for a support executive", () => {
    const manager = new Set(["refund.process", "payment.dispute.advise", "payment.record.view", "invoice.view", "settings.financial.change"]);
    expect(landingPath(manager)).toBe("/internal/finance/refunds");
    expect(workspacesFor(manager)[0].tabs.map((t) => t.label)).toEqual(["Refund requests", "Payment enquiries", "Payment attempts", "Invoices", "Financial settings"]);
    expect(workspacesFor(new Set(["refund.request", "order.all.view"])).map((w) => w.title)).not.toContain("Finance");
  });
});

describe("financial settings values", () => {
  const [gst, stitchingMin] = FINANCE_FIELDS;

  it("turn percentages and rupees into basis points and paise, and back", () => {
    expect(storedValue(gst, 18)).toBe(1800);
    expect(storedValue(gst, 12.5)).toBe(1250);
    expect(storedValue(stitchingMin, 799)).toBe(79_900);
    expect(shownValue(1800)).toBe(18);
  });

  it("refuse negatives, out-of-range values, extra decimals, paise and blanks", () => {
    for (const bad of [-1, 40.01, 1.234, Number.NaN, null, "18"]) expect(storedValue(gst, bad), String(bad)).toBeNull();
    expect(storedValue(stitchingMin, 799.5)).toBeNull();
  });
});

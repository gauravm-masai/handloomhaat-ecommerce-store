import { describe, expect, it } from "vitest";
import { applyBenefits, couponOnMerchandise, evaluateOffer, shareProportional, type BenefitLine, type BenefitInput, type OfferRule } from "@/modules/pricing/benefits";

const rupees = (n: number) => n * 100;
const line = (key: string, productId: string, merch: number, fees = 0, collectionIds: string[] = []): BenefitLine => ({ key, productId, collectionIds, merchandisePaise: rupees(merch), feesPaise: rupees(fees) });
const offer = (o: Partial<OfferRule> & Pick<OfferRule, "id">): OfferRule => ({
  name: o.id,
  code: null,
  type: "FIXED",
  amountPaise: null,
  percentBps: null,
  maxDiscountPaise: null,
  minSpendPaise: 0,
  productIds: [],
  collectionIds: [],
  ...o,
});
const base = (over: Partial<BenefitInput>): BenefitInput => ({
  lines: [],
  automatic: [],
  code: null,
  pointsRequested: 0,
  pointsAvailable: 0,
  pointValuePaise: 100,
  giftRequested: false,
  giftBalancePaise: 0,
  ...over,
});

describe("shareProportional", () => {
  it("adds up exactly and gives leftovers to the largest remainders", () => {
    expect(shareProportional(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(shareProportional(0, [5, 5])).toEqual([0, 0]);
    expect(shareProportional(10, [0, 0])).toEqual([0, 0]);
    const parts = shareProportional(333_333, [123_456, 789_012, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(333_333);
  });
});

describe("one offer", () => {
  const lines = [line("a", "silk", 5000), line("b", "kurta", 2500)];

  it("takes a percentage of only the pieces it covers, up to its cap", () => {
    const o = offer({ id: "o", type: "PERCENT", percentBps: 1000, maxDiscountPaise: rupees(200), productIds: ["silk"] });
    expect(evaluateOffer(o, lines)).toMatchObject({ ok: true, savingPaise: rupees(200), eligibleKeys: ["a"] });
    expect(evaluateOffer({ ...o, maxDiscountPaise: null }, lines)).toMatchObject({ ok: true, savingPaise: rupees(500) });
  });

  it("counts only covered pieces towards the minimum", () => {
    const o = offer({ id: "o", amountPaise: rupees(300), productIds: ["kurta"], minSpendPaise: rupees(3000) });
    expect(evaluateOffer(o, lines)).toEqual({ ok: false, reason: "MINIMUM" }); // the saree does not count
    expect(evaluateOffer({ ...o, minSpendPaise: rupees(2500) }, lines)).toMatchObject({ ok: true, savingPaise: rupees(300) });
  });

  it("never discounts more than the covered merchandise, and ignores fees", () => {
    const o = offer({ id: "o", amountPaise: rupees(9000), productIds: ["kurta"] });
    expect(evaluateOffer(o, [line("b", "kurta", 2500, 800)])).toMatchObject({ savingPaise: rupees(2500) });
  });

  it("fails when nothing in the bag is covered, and covers every piece when no list is given", () => {
    expect(evaluateOffer(offer({ id: "o", amountPaise: 100, productIds: ["other"] }), lines)).toEqual({ ok: false, reason: "NO_ELIGIBLE_ITEM" });
    expect(evaluateOffer(offer({ id: "o", amountPaise: 100 }), lines)).toMatchObject({ ok: true, eligibleKeys: ["a", "b"] });
  });

  it("matches by collection", () => {
    const l = [line("a", "p1", 1000, 0, ["wedding"])];
    expect(evaluateOffer(offer({ id: "o", amountPaise: 100, collectionIds: ["wedding"] }), l)).toMatchObject({ ok: true });
    expect(evaluateOffer(offer({ id: "o", amountPaise: 100, collectionIds: ["festive"] }), l)).toMatchObject({ ok: false });
  });
});

describe("combining benefits (PRD-05 rule A)", () => {
  // The wireframe's bag: a Kanjeevaram saree at ₹14,900 and a kurta at ₹2,499.
  const bag = [line("saree", "saree", 14900), line("kurta", "kurta", 2499)];
  const auto = offer({ id: "auto", name: "Kurta edit", amountPaise: rupees(300), productIds: ["kurta"], minSpendPaise: rupees(2000) });
  const weave10 = offer({ id: "w10", name: "Silk saree edit", code: "WEAVE10", type: "PERCENT", percentBps: 1000, maxDiscountPaise: rupees(2000), productIds: ["saree"], minSpendPaise: rupees(5000) });

  it("applies the automatic ₹300 alone: ₹17,099 payable", () => {
    const r = applyBenefits(base({ lines: bag, automatic: [auto] }));
    expect(r.discountPaise).toBe(rupees(300));
    expect(r.winner?.offerId).toBe("auto");
    expect(r.excluded).toBeNull();
  });

  it("lets the larger code replace the automatic offer and says which was set aside", () => {
    const r = applyBenefits(base({ lines: bag, automatic: [auto], code: { offer: weave10 } }));
    expect(r.winner).toMatchObject({ offerId: "w10", savingPaise: rupees(1490) });
    expect(r.excluded).toMatchObject({ offerId: "auto", savingPaise: rupees(300) });
    expect(r.code).toEqual({ state: "APPLIED", offerId: "w10" });
    // Only one discount: the kurta, which the code does not cover, is not discounted.
    expect(r.lines.find((l) => l.key === "kurta")?.discountPaise).toBe(0);
  });

  it("reports a valid code that loses as excluded, not rejected", () => {
    const small = offer({ id: "small", code: "SMALL", amountPaise: rupees(50) });
    const r = applyBenefits(base({ lines: bag, automatic: [auto], code: { offer: small } }));
    expect(r.winner?.offerId).toBe("auto");
    expect(r.code).toEqual({ state: "EXCLUDED", offerId: "small" });
  });

  it("breaks a tie by the lower offer ID so the result never flips", () => {
    const a = offer({ id: "a", amountPaise: rupees(100) });
    const b = offer({ id: "b", amountPaise: rupees(100) });
    expect(applyBenefits(base({ lines: bag, automatic: [b, a] })).winner?.offerId).toBe("a");
  });

  it("passes a rejection through and still applies the automatic offer", () => {
    const r = applyBenefits(base({ lines: bag, automatic: [auto], code: { reason: "EXPIRED" } }));
    expect(r.code).toEqual({ state: "REJECTED", reason: "EXPIRED" });
    expect(r.discountPaise).toBe(rupees(300));
  });

  it("rejects a code whose minimum is not met by the pieces it covers", () => {
    const r = applyBenefits(base({ lines: [line("saree", "saree", 4000)], code: { offer: weave10 } }));
    expect(r.code).toEqual({ state: "REJECTED", reason: "MINIMUM" });
    expect(r.discountPaise).toBe(0);
  });

  it("keeps points off a discounted piece: 424 points go to the kurta only, ₹15,485 payable", () => {
    const r = applyBenefits(base({ lines: bag, code: { offer: weave10 }, pointsRequested: 424, pointsAvailable: 424 }));
    expect(r.pointsUsed).toBe(424);
    expect(r.lines.find((l) => l.key === "saree")?.pointsPaise).toBe(0);
    expect(r.lines.find((l) => l.key === "kurta")?.pointsPaise).toBe(rupees(424));
    const gross = rupees(14900 + 2499);
    expect(gross - r.discountPaise - r.pointsPaise).toBe(rupees(15485));
  });

  it("never uses more points than the balance or than the undiscounted merchandise", () => {
    expect(applyBenefits(base({ lines: bag, pointsRequested: 99999, pointsAvailable: 120 })).pointsUsed).toBe(120);
    expect(applyBenefits(base({ lines: [line("k", "kurta", 2499)], pointsRequested: 99999, pointsAvailable: 99999 })).pointsUsed).toBe(2499);
    expect(applyBenefits(base({ lines: bag, pointsRequested: -5, pointsAvailable: 10 })).pointsUsed).toBe(0);
  });

  it("gives the LLD example: 10% off ₹5,000 and ₹200 of points on a ₹3,000 saree is ₹7,300", () => {
    const ten = offer({ id: "t", type: "PERCENT", percentBps: 1000, productIds: ["a"] });
    const r = applyBenefits(base({ lines: [line("a", "a", 5000), line("b", "b", 3000)], automatic: [ten], pointsRequested: 200, pointsAvailable: 500 }));
    expect(rupees(8000) - r.discountPaise - r.pointsPaise).toBe(rupees(7300));
    expect(r.lines.find((l) => l.key === "b")?.pointsPaise).toBe(rupees(200));
  });

  it("splits points as whole points, never a fraction of one", () => {
    const r = applyBenefits(base({ lines: [line("a", "a", 1000), line("b", "b", 1000), line("c", "c", 1000)], pointsRequested: 100, pointsAvailable: 100 }));
    for (const l of r.lines) expect(l.pointsPaise % 100).toBe(0);
    expect(r.lines.reduce((s, l) => s + l.pointsPaise, 0)).toBe(rupees(100));
  });

  it("lets the gift coupon pay merchandise then extras on undiscounted pieces only", () => {
    const onlySaree = offer({ id: "s", amountPaise: rupees(500), productIds: ["saree"] });
    const withFees = [line("saree", "saree", 4000, 1000), line("kurta", "kurta", 2000, 799)];
    const r = applyBenefits(base({ lines: withFees, automatic: [onlySaree], giftRequested: true, giftBalancePaise: rupees(15000) }));
    expect(r.lines.find((l) => l.key === "saree")?.couponPaise).toBe(0); // discounted: takes no coupon
    expect(r.lines.find((l) => l.key === "kurta")?.couponPaise).toBe(rupees(2799)); // its piece and its stitching
    expect(r.couponPaise).toBe(rupees(2799));
  });

  it("caps the coupon at what is left to pay and at its own balance", () => {
    const l = [line("k", "k", 3000)];
    expect(applyBenefits(base({ lines: l, giftRequested: true, giftBalancePaise: rupees(1000) })).couponPaise).toBe(rupees(1000));
    expect(applyBenefits(base({ lines: l, giftRequested: true, giftBalancePaise: rupees(9000), pointsRequested: 1000, pointsAvailable: 1000 })).couponPaise).toBe(rupees(2000));
    expect(applyBenefits(base({ lines: l, giftRequested: false, giftBalancePaise: rupees(9000) })).couponPaise).toBe(0);
  });

  it("allocates every rupee exactly once: nothing is paid twice", () => {
    const lines3 = [line("a", "a", 7777, 799), line("b", "b", 3333, 0), line("c", "c", 999, 100)];
    const r = applyBenefits(base({ lines: lines3, pointsRequested: 4000, pointsAvailable: 4000, giftRequested: true, giftBalancePaise: rupees(15000) }));
    for (const [i, l] of r.lines.entries()) {
      const owed = lines3[i].merchandisePaise + lines3[i].feesPaise;
      expect(l.discountPaise + l.pointsPaise + l.couponPaise).toBeLessThanOrEqual(owed);
      expect(l.pointsPaise).toBeLessThanOrEqual(lines3[i].merchandisePaise);
    }
    expect(r.lines.reduce((s, l) => s + l.pointsPaise, 0)).toBe(r.pointsPaise);
    expect(r.lines.reduce((s, l) => s + l.couponPaise, 0)).toBe(r.couponPaise);
  });
});

describe("what a coupon paid", () => {
  it("is merchandise first, so extras paid by coupon are not counted as earning cash", () => {
    expect(couponOnMerchandise({ merchandisePaise: rupees(2000), pointsPaise: rupees(500), couponPaise: rupees(1700) })).toBe(rupees(1500));
    expect(couponOnMerchandise({ merchandisePaise: rupees(2000), pointsPaise: 0, couponPaise: rupees(100) })).toBe(rupees(100));
  });
});

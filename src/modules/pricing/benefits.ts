// How an offer, points and the Diwali gift coupon combine on one bag (PRD-05
// agreed rule A, LLD section 6). Pure: values in, values out. The cart, the
// checkout and the Offers page all call this one function, so there is no
// second calculation anywhere. Money is whole paise.

import { percentOfBase } from "./quote";

export type BenefitLine = {
  key: string;
  productId: string;
  collectionIds: string[];
  /** Price of the pieces themselves for the whole quantity. Discounts and points apply to this only. */
  merchandisePaise: number;
  /** Stitching and custom colour for the whole quantity. Never discounted, never earns points. */
  feesPaise: number;
};

/** An offer that has already passed the checks that need the database: dates, pause, audience and usage limits. */
export type OfferRule = {
  id: string;
  name: string;
  code: string | null;
  type: "FIXED" | "PERCENT";
  amountPaise: number | null;
  percentBps: number | null;
  maxDiscountPaise: number | null;
  minSpendPaise: number;
  /** Empty lists on both sides mean every public product. */
  productIds: string[];
  collectionIds: string[];
};

export type OfferVerdict =
  | { ok: true; savingPaise: number; eligibleKeys: string[] }
  | { ok: false; reason: "NO_ELIGIBLE_ITEM" | "MINIMUM" };

/** What one offer would save on this bag, counting only the pieces it covers. */
export function evaluateOffer(offer: OfferRule, lines: BenefitLine[]): OfferVerdict {
  const whole = offer.productIds.length === 0 && offer.collectionIds.length === 0;
  const eligible = lines.filter(
    (l) => whole || offer.productIds.includes(l.productId) || l.collectionIds.some((c) => offer.collectionIds.includes(c)),
  );
  const eligiblePaise = eligible.reduce((sum, l) => sum + l.merchandisePaise, 0);
  if (eligible.length === 0 || eligiblePaise <= 0) return { ok: false, reason: "NO_ELIGIBLE_ITEM" };
  // Only the pieces the offer covers count towards its minimum.
  if (eligiblePaise < offer.minSpendPaise) return { ok: false, reason: "MINIMUM" };

  let saving = offer.type === "FIXED" ? (offer.amountPaise ?? 0) : percentOfBase(eligiblePaise, offer.percentBps ?? 0);
  if (offer.maxDiscountPaise !== null) saving = Math.min(saving, offer.maxDiscountPaise);
  // A fixed reduction can never exceed the eligible merchandise.
  saving = Math.max(0, Math.min(saving, eligiblePaise));
  return { ok: true, savingPaise: saving, eligibleKeys: eligible.map((l) => l.key) };
}

/**
 * Splits an amount in proportion to weights with whole paise: floors first, then
 * the leftover paise go to the largest fractional remainders (earlier line wins
 * a tie). The parts always add up to the amount. BigInt keeps large values exact.
 */
export function shareProportional(amountPaise: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || amountPaise <= 0) return weights.map(() => 0);
  const total = BigInt(sum);
  const parts = weights.map((w, i) => {
    const product = BigInt(amountPaise) * BigInt(w);
    return { i, floor: product / total, rest: product % total };
  });
  let left = BigInt(amountPaise) - parts.reduce((a, p) => a + p.floor, 0n);
  for (const p of [...parts].sort((a, b) => (b.rest > a.rest ? 1 : b.rest < a.rest ? -1 : a.i - b.i))) {
    if (left <= 0n) break;
    if (weights[p.i] === 0) continue;
    p.floor += 1n;
    left -= 1n;
  }
  return parts.map((p) => Number(p.floor));
}

export type CodeStatus =
  | { state: "NONE" }
  | { state: "APPLIED"; offerId: string }
  /** A valid code, but a larger offer already applies, so this one is set aside. */
  | { state: "EXCLUDED"; offerId: string }
  | { state: "REJECTED"; reason: CodeRejection };

export type CodeRejection =
  | "INVALID"
  | "EXPIRED"
  | "NOT_STARTED"
  | "SIGN_IN"
  | "MEMBERS_ONLY"
  | "TIER"
  | "EXHAUSTED"
  | "USED"
  | "NO_ELIGIBLE_ITEM"
  | "MINIMUM";

export type BenefitInput = {
  lines: BenefitLine[];
  /** Offers that apply without a code, already checked for audience, dates and limits. */
  automatic: OfferRule[];
  /** The offer the shopper's code names, or the reason it cannot be used. Null when no code was entered. */
  code: { offer: OfferRule } | { reason: CodeRejection } | null;
  /** Points the shopper asked to use, and what they have. */
  pointsRequested: number;
  pointsAvailable: number;
  pointValuePaise: number;
  /** Whether the gift coupon was asked for, and what is left on it (zero when none or expired). */
  giftRequested: boolean;
  giftBalancePaise: number;
};

export type LineBenefit = { key: string; discountPaise: number; pointsPaise: number; couponPaise: number };

export type Winner = { offerId: string; name: string; code: string | null; savingPaise: number };

export type BenefitResult = {
  lines: LineBenefit[];
  winner: Winner | null;
  /** A smaller eligible offer that was set aside, shown so the shopper knows why. */
  excluded: Winner | null;
  code: CodeStatus;
  discountPaise: number;
  pointsPaise: number;
  pointsUsed: number;
  /** The most points that could be used on this bag. */
  pointsLimit: number;
  couponPaise: number;
  /** The most gift coupon that could be used on this bag. */
  couponLimitPaise: number;
};

/**
 * One discount, then points, then coupon:
 *  - the single largest saving among the automatic offers and the entered code wins;
 *  - a piece that took a discount takes no points and no gift coupon;
 *  - points pay merchandise only, on pieces without a discount;
 *  - the gift coupon pays what is left on those pieces, merchandise first and then their extras.
 */
export function applyBenefits(input: BenefitInput): BenefitResult {
  const { lines } = input;
  const candidates: { offer: OfferRule; savingPaise: number; eligibleKeys: string[]; isCode: boolean }[] = [];
  let code: CodeStatus = { state: "NONE" };

  for (const offer of input.automatic) {
    const verdict = evaluateOffer(offer, lines);
    if (verdict.ok && verdict.savingPaise > 0) candidates.push({ offer, ...verdict, isCode: false });
  }
  if (input.code) {
    if ("reason" in input.code) code = { state: "REJECTED", reason: input.code.reason };
    else {
      const verdict = evaluateOffer(input.code.offer, lines);
      if (!verdict.ok) code = { state: "REJECTED", reason: verdict.reason };
      else if (verdict.savingPaise <= 0) code = { state: "REJECTED", reason: "NO_ELIGIBLE_ITEM" };
      else candidates.push({ offer: input.code.offer, ...verdict, isCode: true });
    }
  }

  // Largest saving wins; a tie goes to the lower offer ID so the result never flips between reads.
  const ranked = [...candidates].sort((a, b) => b.savingPaise - a.savingPaise || a.offer.id.localeCompare(b.offer.id));
  const best = ranked[0] ?? null;
  const toWinner = (c: (typeof candidates)[number]): Winner => ({ offerId: c.offer.id, name: c.offer.name, code: c.offer.code, savingPaise: c.savingPaise });
  const codeCandidate = candidates.find((c) => c.isCode);
  if (codeCandidate) code = best === codeCandidate ? { state: "APPLIED", offerId: codeCandidate.offer.id } : { state: "EXCLUDED", offerId: codeCandidate.offer.id };
  // The one shown as set aside is the best loser; it is only shown when something else won.
  const second = ranked[1] ?? null;

  const discounts = new Map<string, number>();
  if (best) {
    const covered = lines.filter((l) => best.eligibleKeys.includes(l.key));
    const split = shareProportional(best.savingPaise, covered.map((l) => l.merchandisePaise));
    covered.forEach((l, i) => discounts.set(l.key, split[i]));
  }

  // Pieces with no discount are the only ones that may use points or the coupon.
  const open = lines.filter((l) => !discounts.has(l.key) || discounts.get(l.key) === 0);
  const merchOpen = open.reduce((sum, l) => sum + l.merchandisePaise, 0);

  const pointsLimit = Math.max(0, Math.min(input.pointsAvailable, Math.floor(merchOpen / input.pointValuePaise)));
  const pointsUsed = Math.max(0, Math.min(Math.trunc(input.pointsRequested), pointsLimit));
  const pointsPaise = pointsUsed * input.pointValuePaise;
  // Shared as whole points, never fractions of one, so each line's points can be taken from the ledger exactly.
  const pointsSplit = shareProportional(pointsUsed, open.map((l) => l.merchandisePaise));
  const pointsOf = new Map(open.map((l, i) => [l.key, pointsSplit[i] * input.pointValuePaise]));

  // What each open piece still owes after points: merchandise left plus its extras.
  const owing = open.map((l) => l.merchandisePaise - (pointsOf.get(l.key) ?? 0) + l.feesPaise);
  const couponLimitPaise = Math.max(0, Math.min(input.giftBalancePaise, owing.reduce((a, b) => a + b, 0)));
  const couponPaise = input.giftRequested ? couponLimitPaise : 0;
  const couponSplit = shareProportional(couponPaise, owing);
  const couponOf = new Map(open.map((l, i) => [l.key, couponSplit[i]]));

  const result: LineBenefit[] = lines.map((l) => ({
    key: l.key,
    discountPaise: discounts.get(l.key) ?? 0,
    pointsPaise: pointsOf.get(l.key) ?? 0,
    couponPaise: couponOf.get(l.key) ?? 0,
  }));

  return {
    lines: result,
    winner: best ? toWinner(best) : null,
    excluded: best && second ? toWinner(second) : null,
    code,
    discountPaise: best?.savingPaise ?? 0,
    pointsPaise,
    pointsUsed,
    pointsLimit,
    couponPaise,
    couponLimitPaise,
  };
}

/**
 * Of a line's coupon share, the part that paid merchandise (the coupon pays
 * merchandise first). That part earns no points; the rest paid extras.
 */
export function couponOnMerchandise(line: { merchandisePaise: number; pointsPaise: number; couponPaise: number }): number {
  return Math.min(line.couponPaise, Math.max(0, line.merchandisePaise - line.pointsPaise));
}

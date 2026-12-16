// How much of an order line a refund covers, by where the money came from
// (PRD-07 J04). Pure: it adds up the per-unit amounts saved at checkout and never
// divides an order total.

/** What one unit was charged and how it was paid, as saved on the order line. */
export type Unit = { basePaise: number; stitchingPaise: number; colourPaise: number; discountPaise: number; pointsPaise: number; couponPaise: number };

/** The money paid for a unit: its price and extras, less the discount, the points and the gift coupon. */
export const unitMoney = (u: Unit) => u.basePaise + u.stitchingPaise + u.colourPaise - u.discountPaise - u.pointsPaise - u.couponPaise;

export function sumUnits(units: Unit[]) {
  const sum = (pick: (u: Unit) => number) => units.reduce((total, u) => total + pick(u), 0);
  return {
    merchandisePaise: sum((u) => u.basePaise),
    customisationPaise: sum((u) => u.stitchingPaise + u.colourPaise),
    discountPaise: sum((u) => u.discountPaise),
    pointsPaise: sum((u) => u.pointsPaise),
    couponPaise: sum((u) => u.couponPaise),
    moneyPaise: sum(unitMoney),
  };
}

export type ShareInput = {
  /** One entry per unit of the line, in order: unit 1 first. */
  units: Unit[];
  /** The money collected for the whole line, including exchange credit. */
  collectedPaise: number;
  /** The units this request is for, numbered from 1. */
  ordinals: number[];
  /** The units confirmed cancelled, or returned and received. */
  eligible: number[];
  /** Units and money other refunds or exchanges already hold. */
  claimed: number[];
  claimedMoneyPaise: number;
};

export type Shares = { ok: true; moneyPaise: number; couponPaise: number; pointsPaise: number } | { ok: false; reason: string };

export function refundShares(line: ShareInput): Shares {
  const no = (reason: string) => ({ ok: false as const, reason });
  if (line.units.length === 0 || sumUnits(line.units).moneyPaise !== line.collectedPaise) return no("The saved unit amounts do not add up to what was paid for the line");
  if (line.ordinals.length === 0 || new Set(line.ordinals).size !== line.ordinals.length || line.ordinals.some((n) => n < 1 || n > line.units.length)) {
    return no("The units asked for do not match the order line");
  }
  if (line.ordinals.some((n) => !line.eligible.includes(n))) return no("Not every unit is confirmed cancelled or returned and received");
  if (line.ordinals.some((n) => line.claimed.includes(n))) return no("A unit is already held by another refund or an exchange");
  const share = sumUnits(line.ordinals.map((n) => line.units[n - 1]));
  if (share.moneyPaise > line.collectedPaise - line.claimedMoneyPaise) return no("The amount is more than what is left of the payment");
  return { ok: true, moneyPaise: share.moneyPaise, couponPaise: share.couponPaise, pointsPaise: share.pointsPaise };
}

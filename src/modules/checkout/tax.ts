// Tax and sharing rules for an order. Pure: values in, values out (LLD section 6).

/**
 * The GST already inside a GST-inclusive total: total x rate / (100 + rate),
 * rounded half up to a whole rupee. 18% is 1800 basis points. Prices are never
 * increased by this; it is only shown on the invoice.
 */
export function includedTaxPaise(totalPaise: number, gstBps: number): number {
  const base = 10_000 + gstBps;
  // x = total x gstBps / base paise; rupees = floor(x / 100 + 1/2), written in whole numbers.
  const rupees = Math.floor((2 * totalPaise * gstBps + 100 * base) / (200 * base));
  return rupees * 100;
}

/**
 * Split a whole-rupee amount across weights in proportion, with integer floors,
 * then hand the leftover rupees to the largest fractional remainders (the
 * earlier line wins a tie). The parts always add up to the amount exactly.
 */
export function shareInRupees(amountPaise: number, weights: number[]): number[] {
  const rupees = Math.round(amountPaise / 100);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return weights.map(() => 0);
  const parts = weights.map((w, i) => ({ i, floor: Math.floor((rupees * w) / sum), rest: (rupees * w) % sum }));
  let left = rupees - parts.reduce((a, p) => a + p.floor, 0);
  for (const p of [...parts].sort((a, b) => b.rest - a.rest || a.i - b.i)) {
    if (left <= 0) break;
    p.floor += 1;
    left -= 1;
  }
  return parts.map((p) => p.floor * 100);
}

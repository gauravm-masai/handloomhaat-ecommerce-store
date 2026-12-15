// Exact money and measurement parsing. No floating point anywhere.

/** "4250" or "4250.50" in rupees to whole paise. Null if not a positive amount. */
export function rupeesToPaise(text: string): bigint | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const paise = BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
  return paise > 0n ? paise : null;
}

const QUARTERS: Record<string, number> = { "00": 0, "25": 1, "50": 2, "75": 3 };

/**
 * Inches in steps of 0.25 to whole quarter-inches ("13.5" gives 54), the unit
 * the design stores measurements in. Null for anything else.
 */
export function toQuarterInches(text: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const fraction = QUARTERS[(match[2] ?? "").padEnd(2, "0")];
  if (fraction === undefined) return null;
  const total = Number(match[1]) * 4 + fraction;
  return total > 0 ? total : null;
}

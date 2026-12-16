// The four values the Human Finance Manager owns (PRD-02 J10). Operational
// settings belong to Support and are not here. Screens show percentages and
// rupees; the database keeps basis points and paise. Pure, so it is tested directly.
import { DEFAULT_POLICY } from "@/modules/pricing/quote";

export type FinanceField = { name: "gst" | "stitchingMin" | "stitching" | "customColour"; key: string; label: string; help: string; unit: "%" | "₹"; max: number; fallback: number };

export const FINANCE_FIELDS: FinanceField[] = [
  { name: "gst", key: "tax.gstBps", label: "GST included in prices (%)", help: "Prices do not change. The tax shown within them does.", unit: "%", max: 40, fallback: 1800 },
  { name: "stitchingMin", key: "pricing.stitchingMinPaise", label: "Smallest stitching charge (₹)", help: "Whole rupees.", unit: "₹", max: 10_000, fallback: DEFAULT_POLICY.stitchingMinPaise },
  { name: "stitching", key: "pricing.stitchingBps", label: "Stitching charge (% of the saree price)", help: "The larger of this and the smallest charge applies.", unit: "%", max: 100, fallback: DEFAULT_POLICY.stitchingBps },
  { name: "customColour", key: "pricing.customColourBps", label: "Custom colour charge (% of the saree price)", help: "Added to the saree price.", unit: "%", max: 100, fallback: DEFAULT_POLICY.customColourBps },
];

export type FinanceValues = Record<FinanceField["name"], number>;

/** A stored value as the person reads it: 1800 basis points is 18, 79900 paise is 799. */
export const shownValue = (stored: number) => stored / 100;

/**
 * What to store for a typed value, or null if it cannot be used: percentages take
 * two decimals, rupees none.
 */
export function storedValue(field: FinanceField, shown: unknown): number | null {
  if (typeof shown !== "number" || !Number.isFinite(shown) || shown < 0 || shown > field.max) return null;
  const stored = Math.round(shown * 100);
  if (Math.abs(stored - shown * 100) > 1e-6) return null;
  return field.unit === "₹" && stored % 100 !== 0 ? null : stored;
}

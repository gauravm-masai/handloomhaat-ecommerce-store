// What may be personalised (PRD-03 J06, J07). The Catalog Manager chooses
// eligibility and the choices offered; rates and days are other people's settings.
import { z } from "zod";
import { STITCH_KEYS, type StitchOptions } from "@/modules/cart/config";

export const STITCH_LABELS: Record<keyof StitchOptions, { many: string; one: string }> = {
  designs: { many: "Blouse designs", one: "design" },
  necklines: { many: "Necklines", one: "neckline" },
  sleeves: { many: "Sleeves", one: "sleeve" },
  linings: { many: "Linings", one: "lining" },
};

export const NO_OPTIONS: StitchOptions = { designs: [], necklines: [], sleeves: [], linings: [] };

// Trimmed, without empty rows or the same choice twice in different capitals.
const list = z
  .array(z.string().max(80))
  .max(20)
  .transform((values) => {
    const seen = new Map<string, string>();
    for (const value of values.map((v) => v.trim().replace(/\s+/g, " ")).filter(Boolean)) {
      if (!seen.has(value.toLowerCase())) seen.set(value.toLowerCase(), value);
    }
    return [...seen.values()];
  });

export const personalisationSchema = z.object({
  customColourAllowed: z.boolean(),
  stitchingAllowed: z.boolean(),
  stitching: z.object({ designs: list, necklines: list, sleeves: list, linings: list }),
});
export type Personalisation = z.infer<typeof personalisationSchema>;

export const isSaree = (productType: string | null | undefined) => productType?.trim().toLowerCase() === "saree";

/** Why stitching as entered cannot be saved, or null. */
export function stitchingProblem(p: Personalisation, productType: string | null): { problem: "saree-only" } | { problem: "options"; missing: string[] } | null {
  if (!p.stitchingAllowed) return null;
  if (!isSaree(productType)) return { problem: "saree-only" };
  const missing = STITCH_KEYS.filter((k) => p.stitching[k].length === 0).map((k) => STITCH_LABELS[k].many);
  return missing.length ? { problem: "options", missing } : null;
}

// The rules of a cart line that need no database: what a line's choices are,
// when two lines are "the same", and what one line costs. Pure, so the server
// and the tests use exactly the same code.

import { z } from "zod";
import { quote, type PricingPolicy, type Quote } from "@/modules/pricing/quote";

/** Most units of one line. A guard against typing mistakes, not a stock count: ready items never run out. */
export const MAX_QUANTITY = 10;

export const STITCH_KEYS = ["designs", "necklines", "sleeves", "linings"] as const;

/** The blouse choices a shopper made. A key is missing when the product offers no choice for it. */
export const stitchChoiceSchema = z.object({
  designs: z.string().max(80).optional(),
  necklines: z.string().max(80).optional(),
  sleeves: z.string().max(80).optional(),
  linings: z.string().max(80).optional(),
});
export type StitchChoice = z.infer<typeof stitchChoiceSchema>;

/** The choices a product offers, read from its stored JSON. */
export const stitchOptionsSchema = z.object({
  designs: z.array(z.string()).default([]),
  necklines: z.array(z.string()).default([]),
  sleeves: z.array(z.string()).default([]),
  linings: z.array(z.string()).default([]),
});
export type StitchOptions = z.infer<typeof stitchOptionsSchema>;

/**
 * Whether saved blouse choices are still exactly what the product offers: every
 * choice is on its list, and no list has appeared that the line has no answer for.
 */
export function stitchingStillOffered(choice: StitchChoice, stored: unknown): boolean {
  const offered = stitchOptionsSchema.safeParse(stored);
  if (!offered.success) return false;
  return STITCH_KEYS.every((key) => {
    const chosen = choice[key];
    return offered.data[key].length === 0 ? !chosen : chosen !== undefined && offered.data[key].includes(chosen);
  });
}

/** Most characters of the special instructions for the tailor. */
export const NOTE_MAX = 400;

/**
 * What is saved with a line (`cart_line.config_snapshot`). Measurements are whole
 * quarter-inches by name; they and the note exist only while the line is stitched.
 * `profile` says which saved profile (and which version of it) they were copied from.
 * Lines saved before the studio have none of the three, so each is optional.
 */
export const lineConfigSchema = z.object({
  stitching: stitchChoiceSchema.nullable(),
  customColour: z.string().max(80).nullable(),
  measurements: z.record(z.string(), z.number().int()).nullable().optional(),
  note: z.string().max(NOTE_MAX).nullable().optional(),
  profile: z.object({ id: z.uuid(), version: z.number().int() }).nullable().optional(),
});
export type LineConfig = z.infer<typeof lineConfigSchema>;

const normal = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * The same choices always give the same key, so adding the same saree twice
 * adds to one line, while a different blouse design or colour is a new line.
 * The variant is not in the key: the table's unique rule pairs it with the key.
 */
export function configKey(config: LineConfig): string {
  const parts: string[] = [];
  if (config.stitching) {
    parts.push(`stitch:${STITCH_KEYS.map((k) => `${k}=${normal(config.stitching?.[k] ?? "")}`).join(",")}`);
  }
  if (config.customColour) parts.push(`colour:${normal(config.customColour)}`);
  return parts.join("|") || "plain";
}

/** The blouse choices as one readable line, for example "Princess cut, Round neck". */
export function stitchingSummary(stitching: StitchChoice | null): string {
  if (!stitching) return "";
  return STITCH_KEYS.map((k) => stitching[k]).filter(Boolean).join(", ");
}

export type LinePrice = { quote: Quote; unitPaise: number; totalPaise: number };

/** One unit with its fees, and the line total. Stitching and custom colour are charged for every unit. */
export function priceLine(variantPricePaise: number, config: LineConfig, quantity: number, policy: PricingPolicy): LinePrice {
  const q = quote(variantPricePaise, { stitching: config.stitching !== null, customColour: config.customColour !== null }, policy);
  return { quote: q, unitPaise: q.totalPaise, totalPaise: q.totalPaise * quantity };
}

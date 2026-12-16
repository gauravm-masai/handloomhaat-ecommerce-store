// Stylist rules as plain functions, so they can be tested without a database or
// the AI. The model only suggests. What may be shown, what fits the budget and
// what goes together are decided here.

import { z } from "zod";

const words = z.string().trim().max(60);

/** What the shopper has asked for so far. It lives in the browser tab only. */
export const prefsSchema = z.object({
  occasion: words.optional(),
  /** Whole rupees, for everything recommended together. */
  budget: z.number().int().min(1).max(10_000_000).optional(),
  type: words.optional(),
  fabric: words.optional(),
  weave: words.optional(),
  colour: words.optional(),
  season: words.optional(),
  weather: words.optional(),
  location: words.optional(),
  /** A complete look rather than single pieces. */
  look: z.boolean().optional(),
});
export type Prefs = z.infer<typeof prefsSchema>;
export const PREF_KEYS = Object.keys(prefsSchema.shape) as (keyof Prefs)[];

/** One visible, purchasable product, as far as styling needs to know it. */
export type Candidate = {
  code: string;
  name: string;
  type: string;
  weave: string | null;
  fabric: string | null;
  occasion: string | null;
  state: string | null;
  colours: string[];
  /** The lowest price of its variants, in paise. */
  pricePaise: number;
};

export type Mismatch = "occasion" | "fabric" | "weave" | "colour";

const same = (a: string | null | undefined, b: string) => (a ?? "").toLowerCase() === b.toLowerCase();
const hasColour = (c: Candidate, colour: string) => c.colours.some((x) => x.toLowerCase().includes(colour.toLowerCase()));

/** Which stated wishes a piece does not meet, so an alternative is never passed off as a match. */
export function mismatches(c: Candidate, prefs: Prefs): Mismatch[] {
  const out: Mismatch[] = [];
  if (prefs.occasion && !same(c.occasion, prefs.occasion)) out.push("occasion");
  if (prefs.fabric && !same(c.fabric, prefs.fabric)) out.push("fabric");
  if (prefs.weave && !same(c.weave, prefs.weave)) out.push("weave");
  if (prefs.colour && !hasColour(c, prefs.colour)) out.push("colour");
  return out;
}

const WEIGHT: Record<Mismatch, number> = { colour: 40, weave: 40, fabric: 30, occasion: 30 };
const score = (c: Candidate, prefs: Prefs) => -mismatches(c, prefs).reduce((n, m) => n + WEIGHT[m], 0);

/** What a second piece in a look can be, for each kind of first piece. */
const PARTNERS: Record<string, string[]> = {
  saree: ["blouse"],
  blouse: ["saree"],
  kurta: ["dupatta", "stole", "shawl"],
  dupatta: ["kurta"],
  stole: ["kurta", "shirt"],
  shawl: ["kurta", "shirt"],
  shirt: ["stole", "shawl"],
};
const CALM = ["black", "white", "ivory", "beige", "cream", "gold", "navy", "indigo"];

export type Selection = {
  picks: Candidate[];
  /** True when the first two picks are one outfit, priced together. */
  look: boolean;
  /** Set when nothing could be shown: the lowest price of the kind asked for, if there is one. */
  lowestPaise: number | null;
  /** True when a pick the model asked for was not allowed, so its words cannot be trusted either. */
  dropped: boolean;
};

export const SINGLE_PICKS = 3;

/**
 * Turns the model's suggestions into what may be shown. The budget and the kind
 * of piece are binding; everything else only changes the order. The anchor is a
 * piece the shopper chose, and is kept whatever else changes.
 */
export function select(catalogue: Candidate[], prefs: Prefs, wanted: string[], anchor: string | null = null): Selection {
  const limit = prefs.budget ? prefs.budget * 100 : Infinity;
  const ofType = catalogue.filter((c) => !prefs.type || same(c.type, prefs.type));
  const byCode = new Map(catalogue.map((c) => [c.code, c]));
  const ranked = [...ofType].sort((a, b) => score(b, prefs) - score(a, prefs) || a.pricePaise - b.pricePaise || a.code.localeCompare(b.code));
  const chosen = wanted.flatMap((code) => byCode.get(code) ?? []);
  const fixed = anchor ? byCode.get(anchor) : undefined;
  const fits = (c: Candidate) => c.pricePaise <= limit && (!prefs.type || same(c.type, prefs.type));
  const order = [...new Set([...(fixed ? [fixed] : []), ...chosen.filter(fits), ...ranked.filter(fits)])];
  const lowest = ofType.length ? Math.min(...ofType.map((c) => c.pricePaise)) : null;
  const dropped = chosen.length < wanted.length;

  if (!prefs.look && !fixed) {
    const picks = order.slice(0, SINGLE_PICKS);
    return { picks, look: false, lowestPaise: picks.length ? null : lowest, dropped: dropped || chosen.some((c) => !fits(c)) };
  }

  // A look: the first piece that has a partner the budget can still cover.
  const firsts = fixed ? [fixed] : order.filter((c) => prefs.type || c.type === "saree" || c.type === "kurta");
  for (const first of firsts) {
    if (first.pricePaise > limit) continue;
    const kinds = PARTNERS[first.type.toLowerCase()] ?? [];
    const pairScore = (c: Candidate) =>
      (chosen.includes(c) ? 100 : 0) +
      (c.colours.some((x) => first.colours.some((y) => same(x, y))) ? 20 : 0) +
      (c.colours.some((x) => CALM.includes(x.toLowerCase())) ? 15 : 0) +
      (same(c.occasion, prefs.occasion ?? first.occasion ?? "") ? 10 : 0);
    const partner = catalogue
      .filter((c) => c.code !== first.code && kinds.includes(c.type.toLowerCase()) && first.pricePaise + c.pricePaise <= limit)
      .sort((a, b) => pairScore(b) - pairScore(a) || a.pricePaise - b.pricePaise || a.code.localeCompare(b.code))[0];
    if (partner) {
      return { picks: [first, partner], look: true, lowestPaise: null, dropped: dropped || chosen.some((c) => c !== first && c !== partner) };
    }
  }
  // No pair fits: show what does, as single pieces, and say so.
  const picks = order.filter((c) => c.pricePaise <= limit).slice(0, SINGLE_PICKS);
  return { picks, look: false, lowestPaise: picks.length ? null : lowest, dropped: true };
}

/** The model's reply. Anything missing or of the wrong kind makes the whole reply unusable. */
const blank = z.union([words, z.null()]).optional();
export const replySchema = z.object({
  onTopic: z.boolean(),
  preferences: z.object({
    occasion: blank,
    budget: z.union([z.number(), z.null()]).optional(),
    type: blank,
    fabric: blank,
    weave: blank,
    colour: blank,
    season: blank,
    weather: blank,
    location: blank,
    look: z.union([z.boolean(), z.null()]).optional(),
  }),
  picks: z.array(z.string().max(80)).max(8),
  reply: z.string().max(1200),
});
export type ModelReply = z.infer<typeof replySchema>;

export function parseReply(answer: string): ModelReply | null {
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = replySchema.safeParse(JSON.parse(answer.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** A value left out keeps what was asked before; null or empty clears it. */
export function mergePrefs(before: Prefs, next: ModelReply["preferences"]): Prefs {
  const merged: Record<string, unknown> = { ...before };
  for (const key of PREF_KEYS) {
    const value = next[key];
    if (value === undefined) continue;
    if (value === null || value === "" || value === false) delete merged[key];
    else merged[key] = key === "budget" ? Math.round(value as number) : value;
  }
  const parsed = prefsSchema.safeParse(merged);
  return parsed.success ? parsed.data : before;
}

/** The model's own words are shown only if they hold no price, link or guarantee: those come from our records. */
export const safeProse = (text: string) =>
  text.length > 0 && !/https?:|www\.|₹|\b(rs\.?|inr|rupees?|lakh)\b|\d{3,}|guarantee|in stock|discount|% off/i.test(text);

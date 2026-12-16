// The craft passport's facts. Checkout freezes them on the order line, so a later
// correction or withdrawal does not change what a buyer can read. No database here.
import { z } from "zod";

/** In the order shown. Each has a label in the storefront text table as `passport.{key}`. */
export const PASSPORT_KEYS = ["product", "origin", "weaver", "craft", "weave", "technique", "materials", "process", "dimensions", "care"] as const;
export type PassportKey = (typeof PASSPORT_KEYS)[number];
export type Passport = Partial<Record<PassportKey, string>>;

type Source = {
  code?: string | null;
  state?: string | null;
  region?: string | null;
  craft?: string | null;
  weave?: string | null;
  technique?: string | null;
  materials?: string | null;
  process?: string | null;
  dimensions?: string | null;
  care?: string | null;
};

export const PASSPORT_SELECT = {
  code: true,
  state: true,
  region: true,
  craft: true,
  weave: true,
  technique: true,
  materials: true,
  process: true,
  dimensions: true,
  care: true,
} as const;

/** A missing detail is left out, never shown as a blank. */
export function passportOf(product: Source, weaverName: string | null): Passport {
  const all: Record<PassportKey, string | null | undefined> = {
    product: product.code,
    origin: [product.state, product.region].filter(Boolean).join(", "),
    weaver: weaverName,
    craft: product.craft,
    weave: product.weave,
    technique: product.technique,
    materials: product.materials,
    process: product.process,
    dimensions: product.dimensions,
    care: product.care,
  };
  return Object.fromEntries(PASSPORT_KEYS.flatMap((k) => (all[k] ? [[k, all[k]]] : [])));
}

export const passportRows = (passport: Passport): [PassportKey, string][] => PASSPORT_KEYS.flatMap((k) => (passport[k] ? [[k, passport[k]] as [PassportKey, string]] : []));

const stored = z.object({ passport: z.partialRecord(z.enum(PASSPORT_KEYS), z.string()) });

/**
 * What an order line shows. An older order froze only the maker, weave and state,
 * so it shows those; today's product is never read to fill the gaps.
 */
export function purchasedPassport(productSnapshot: unknown, line: { weaverName: string; weave: string; state: string }): Passport {
  const kept = stored.safeParse(productSnapshot);
  if (kept.success) return kept.data.passport;
  return passportOf({ weave: line.weave, state: line.state }, line.weaverName);
}

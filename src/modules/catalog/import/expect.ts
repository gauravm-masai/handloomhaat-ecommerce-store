// Optional expected totals, given on the command line. Nothing about the
// current dataset is fixed in the importer: a run passes expectations when the
// operator wants the totals confirmed (for example the 100-product build).

import type { Validated } from "./validate";

export type Expectations = Partial<
  Record<
    "expect-products" | "expect-skus" | "expect-weavers" | "expect-portfolio" | "expect-images" | "expect-variations" | "expect-tryon",
    string
  >
>;

export function checkExpectations(v: Validated, given: Expectations): string[] {
  const actual: Record<keyof Expectations, number> = {
    "expect-products": v.plan.products.length,
    "expect-skus": v.plan.products.reduce((n, p) => n + p.variants.length, 0),
    "expect-weavers": v.plan.weavers.length,
    "expect-portfolio": v.assets.stats.portfolioImages,
    "expect-images": v.assets.stats.productImages,
    "expect-variations": v.assets.stats.variations,
    "expect-tryon": v.assets.stats.tryOnVariations,
  };
  const misses: string[] = [];
  for (const [flag, value] of Object.entries(given) as [keyof Expectations, string | undefined][]) {
    if (value === undefined || !(flag in actual)) continue;
    if (Number(value) !== actual[flag]) misses.push(`${flag.replace("expect-", "")}: expected ${value}, found ${actual[flag]}`);
  }
  return misses;
}

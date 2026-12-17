import type { ProfileView } from "@/modules/cart/studio";
import type { PricingPolicy } from "@/modules/pricing/quote";
import type { StitchingOptions, DetailVariant } from "@/modules/storefront/product";

export const STITCH_FIELDS = [
  ["designs", "stitch.design"],
  ["necklines", "stitch.neckline"],
  ["sleeves", "stitch.sleeves"],
  ["linings", "stitch.lining"],
] as const;

/** Everything the shopper has chosen so far. A shade of "" means the original colour. */
export type Draft = {
  sku: string;
  shade: string;
  stitchOn: boolean;
  stitch: Record<string, string>;
  profileId: string | null;
  values: Record<string, string>;
  saveAs: string;
  note: string;
};

export type StudioProduct = {
  name: string;
  slug: string;
  facts: string;
  variants: DetailVariant[];
  photos: { variantId: string | null; url: string; alt: string }[];
  stitching: StitchingOptions | null;
  customColours: string[] | null;
  /** Virtual try-on is switched on for this piece and this shopper may use it. */
  tryOn: boolean;
};

export type StudioProps = {
  product: StudioProduct;
  draft: Draft;
  lineId: string | null;
  profiles: ProfileView[];
  policy: PricingPolicy;
  /** The studio's own strings, and the measurement labels shared with checkout. */
  copy: Record<string, string>;
  measureCopy: Record<string, string>;
  /** The shopper's saved AI choice, whether the AI is set up, and the day's shared allowance. */
  ai: { consent: boolean; available: boolean; limit: number; left: number };
};

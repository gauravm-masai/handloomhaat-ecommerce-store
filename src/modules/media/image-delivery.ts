// Chooses which stored size to send for each place a picture is shown. Pure:
// no files, no database. The storefront turns the result into an <img> with
// a srcset, so the browser downloads the smallest file that is sharp enough.

import {
  VARIATION_FILES,
  VARIATION_SIZES,
  type VariationName,
} from "./image-config";
import { variationKey } from "./image-keys";

/** Every place the storefront shows a catalogue picture. */
export type ImageUse =
  | "autocomplete"
  | "miniCart"
  | "cart"
  | "checkout"
  | "orderHistory"
  | "wishlist"
  | "listing"
  | "homeCard"
  | "recent"
  | "gallery"
  | "fullscreen"
  | "zoom";

type Rule = {
  /** The size used when the browser sends no hint, and the one nearest in sharpness. */
  main: VariationName;
  /** Sizes the browser may pick from. The second is for high density screens. */
  ladder: VariationName[];
};

export const IMAGE_RULES: Record<ImageUse, Rule> = {
  autocomplete: { main: "thumbnail", ladder: ["thumbnail", "small"] },
  miniCart: { main: "thumbnail", ladder: ["thumbnail", "small"] },
  cart: { main: "thumbnail", ladder: ["thumbnail", "small"] },
  checkout: { main: "thumbnail", ladder: ["thumbnail", "small"] },
  orderHistory: { main: "thumbnail", ladder: ["thumbnail", "small"] },
  wishlist: { main: "small", ladder: ["small", "medium"] },
  listing: { main: "large", ladder: ["small", "medium", "large", "xl"] },
  homeCard: { main: "large", ladder: ["small", "medium", "large", "xl"] },
  recent: { main: "medium", ladder: ["small", "medium", "large"] },
  gallery: { main: "xl", ladder: ["medium", "large", "xl", "xxl"] },
  fullscreen: { main: "xxl", ladder: ["xl", "xxl", "zoom"] },
  zoom: { main: "zoom", ladder: ["zoom"] },
};

/** The sizes a browser can use on a page: everything except the try-on file. */
const SHOWN: VariationName[] = ["thumbnail", "small", "medium", "large", "xl", "xxl", "zoom"];

export type StoredPicture = {
  baseKey: string;
  /** The sizes that exist. A portfolio photo that is small has fewer. */
  kinds: string[];
};

export type DeliveredPicture = {
  /** The main size: the fallback for browsers without srcset. */
  key: string;
  width: number;
  height: number;
  /** Object keys with their pixel width, for a srcset. */
  candidates: { key: string; width: number }[];
};

const NAME_OF: Record<string, VariationName> = {
  THUMBNAIL: "thumbnail",
  SMALL: "small",
  MEDIUM: "medium",
  LARGE: "large",
  XL: "xl",
  XXL: "xxl",
  ZOOM: "zoom",
  TRY_ON: "try-on",
};

/** Database enum value (XXL, TRY_ON) to the size name (xxl, try-on). */
export const variationNameOf = (kind: string): VariationName | null => NAME_OF[kind] ?? null;

/** Size name to database enum value. */
export const kindOf = (name: VariationName): string => name.toUpperCase().replace("-", "_");

/**
 * Picks the stored sizes for a use. If the wanted size was never made (the
 * original was too small), the nearest larger one is used, then the nearest
 * smaller. A picture is never stretched.
 */
export function deliver(picture: StoredPicture, use: ImageUse): DeliveredPicture | null {
  const have = new Set(picture.kinds.map(variationNameOf).filter((n): n is VariationName => n !== null));
  const shown = SHOWN.filter((name) => have.has(name));
  if (shown.length === 0) return null;

  const rule = IMAGE_RULES[use];
  const nearest = (wanted: VariationName): VariationName => {
    if (have.has(wanted)) return wanted;
    const at = SHOWN.indexOf(wanted);
    const larger = SHOWN.slice(at + 1).find((name) => have.has(name));
    if (larger) return larger;
    return [...SHOWN.slice(0, at)].reverse().find((name) => have.has(name)) ?? (shown[0] as VariationName);
  };

  const main = nearest(rule.main);
  const chosen = [...new Set(rule.ladder.map(nearest).concat(main))];
  chosen.sort((a, b) => VARIATION_SIZES[a].width - VARIATION_SIZES[b].width);

  return {
    key: variationKey(picture.baseKey, main),
    width: VARIATION_SIZES[main].width,
    height: VARIATION_SIZES[main].height,
    candidates: chosen.map((name) => ({ key: variationKey(picture.baseKey, name), width: VARIATION_SIZES[name].width })),
  };
}

/** The designated try-on file of a picture, or null when it has none. */
export function tryOnKey(picture: StoredPicture): string | null {
  return picture.kinds.includes("TRY_ON") ? variationKey(picture.baseKey, "try-on") : null;
}

export const mimeOf = (name: VariationName): string => VARIATION_FILES[name].mimeType;

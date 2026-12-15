export const IMAGE_VARIANTS = {
  thumbnail: {
    width: 160,
    height: 200,
    quality: 80,
  },
  small: {
    width: 320,
    height: 400,
    quality: 80,
  },
  medium: {
    width: 480,
    height: 600,
    quality: 82,
  },
  large: {
    width: 640,
    height: 800,
    quality: 85,
  },
  xl: {
    width: 960,
    height: 1200,
    quality: 88,
  },
  xxl: {
    width: 1280,
    height: 1600,
    quality: 90,
  },
  zoom: {
    width: 1920,
    height: 2400,
    quality: 92,
  },
} as const;

export const TRY_ON_CONFIG = {
  width: 1024,
  height: 1280,
  quality: 95,
} as const;

export type ImageVariant = keyof typeof IMAGE_VARIANTS;

// ─────────────── Names, files and storage layout (shared) ───────────────

/** The stored sizes in the order they are generated, smallest first. */
export const VARIATION_NAMES = [
  "thumbnail",
  "small",
  "medium",
  "large",
  "xl",
  "xxl",
  "zoom",
  "try-on",
] as const;

export type VariationName = (typeof VARIATION_NAMES)[number];

/** File name and MIME type of each stored size inside a picture's folder. */
export const VARIATION_FILES: Record<VariationName, { file: string; mimeType: string }> = {
  thumbnail: { file: "thumbnail.webp", mimeType: "image/webp" },
  small: { file: "small.webp", mimeType: "image/webp" },
  medium: { file: "medium.webp", mimeType: "image/webp" },
  large: { file: "large.webp", mimeType: "image/webp" },
  xl: { file: "xl.webp", mimeType: "image/webp" },
  xxl: { file: "xxl.webp", mimeType: "image/webp" },
  zoom: { file: "zoom.webp", mimeType: "image/webp" },
  "try-on": { file: "try-on.jpg", mimeType: "image/jpeg" },
};

/** Pixel size of each stored size. */
export const VARIATION_SIZES: Record<VariationName, { width: number; height: number }> = {
  thumbnail: IMAGE_VARIANTS.thumbnail,
  small: IMAGE_VARIANTS.small,
  medium: IMAGE_VARIANTS.medium,
  large: IMAGE_VARIANTS.large,
  xl: IMAGE_VARIANTS.xl,
  xxl: IMAGE_VARIANTS.xxl,
  zoom: IMAGE_VARIANTS.zoom,
  "try-on": { width: TRY_ON_CONFIG.width, height: TRY_ON_CONFIG.height },
};

/** Recorded on every stored picture so a later change to the settings is visible. */
export const PROCESSING_VERSION = "sharp-webp-v1";

/** Public bucket: the storefront's pictures. Private bucket: the original uploads. */
export const PUBLIC_BUCKET = "handloomhaat-catalog";
export const MASTER_BUCKET = "handloomhaat-masters";

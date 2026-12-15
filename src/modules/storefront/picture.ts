// Turns a stored picture into what a page needs: the address of the right
// size for the place it is shown, a srcset so the browser can pick a sharper
// or lighter file, and the pixel size for a stable layout.

import { mediaUrl } from "@/modules/content/media";
import { deliver, type ImageUse, type StoredPicture } from "@/modules/media/image-delivery";
import { variationKey } from "@/modules/media/image-keys";

export type Picture = {
  url: string;
  alt: string;
  /** Present for catalogue pictures. Pictures from the content tables have none. */
  srcSet?: string;
  width?: number;
  height?: number;
};

export type PictureRow = StoredPicture & { altText: string };

export function toPicture(image: PictureRow | null | undefined, use: ImageUse): Picture | null {
  if (!image) return null;
  const chosen = deliver(image, use);
  if (!chosen) return null;
  return {
    url: mediaUrl(chosen.key),
    alt: image.altText,
    srcSet: chosen.candidates.map((c) => `${mediaUrl(c.key)} ${c.width}w`).join(", "),
    width: chosen.width,
    height: chosen.height,
  };
}

/** The address of one size, for the full-screen and zoom views. Null when that size was not made. */
export function sizeUrl(image: StoredPicture, use: "fullscreen" | "zoom"): string | null {
  const chosen = deliver(image, use);
  return chosen ? mediaUrl(chosen.key) : null;
}

/** The thumbnail's object key, kept on order lines so order history keeps working. */
export const thumbnailKey = (image: StoredPicture): string => variationKey(image.baseKey, "thumbnail");

/**
 * The srcset for an order or checkout line, from the thumbnail key kept on the
 * line. Product pictures always have the thumbnail and small sizes.
 */
export function thumbnailSrcSet(thumbnail: string): string {
  const base = thumbnail.replace(/\/thumbnail\.webp$/, "");
  return `${mediaUrl(variationKey(base, "thumbnail"))} 160w, ${mediaUrl(variationKey(base, "small"))} 320w`;
}

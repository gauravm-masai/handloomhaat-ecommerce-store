import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { weaverHref } from "@/modules/content/links";
import { toPicture } from "./picture";

/** The slot the Marketing & Loyalty Manager edits to choose the picture beside sign-in, sign-up and recovery. */
export const AUTH_EDITORIAL_SLOT = "auth.editorial";

export type AuthEditorial = {
  imageUrl: string;
  imageSrcSet?: string;
  alt: string;
  name: string;
  weave: string | null;
  state: string | null;
  weaver: { name: string; href: string } | null;
};

/**
 * The editorial picture for the account pages, or null for the form-only layout.
 * A placement of type "product" points at a product code. The picture is that product's
 * cover (front) image, and the name, weave, state and weaver are read from the product,
 * so editing the product updates this page. The first placement whose product is
 * published, open to guests and has a picture wins; a missing or hidden product is skipped.
 */
/** Reads one slot. Split from the cached reader below so tests can use a slot of their own. */
export async function loadAuthEditorial(slot: string): Promise<AuthEditorial | null> {
  const db = getDb();
  const rows = await db.placement.findMany({
    where: { slot, active: true, targetType: "product" },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  for (const row of rows) {
    const product = await db.product.findFirst({
      where: { code: row.targetRef, ...publicProducts },
      select: {
        name: true,
        weave: true,
        state: true,
        weaver: { select: { name: true, slug: true } },
        // Lowest position is the cover, which is the front view. Try-on frames are not editorial pictures.
        images: { where: { variantId: null }, orderBy: coverFirst, take: 1, select: { baseKey: true, kinds: true, altText: true } },
      },
    });
    const image = product?.images[0];
    const picture = toPicture(image, "gallery");
    if (!product || !image || !picture) continue;
    return {
      imageUrl: picture.url,
      imageSrcSet: picture.srcSet,
      alt: image.altText,
      name: product.name,
      weave: product.weave,
      state: product.state,
      weaver: product.weaver ? { name: product.weaver.name, href: weaverHref(product.weaver.slug) } : null,
    };
  }
  return null;
}

export const getAuthEditorial = cache(() => loadAuthEditorial(AUTH_EDITORIAL_SLOT));

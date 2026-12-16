import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { formatInr } from "@/lib/money";
import { publicProducts } from "@/modules/catalog/visibility";
import { productHref, weaverHref } from "@/modules/content/links";
import { toPicture, type Picture, type PictureRow } from "./picture";

export type { Picture };

/** What a product card shows. Everything else about a product is read on its own page. */
export type ProductCard = {
  id: string;
  code: string;
  slug: string;
  href: string;
  name: string;
  weave: string | null;
  state: string | null;
  maker: { name: string; href: string } | null;
  price: string;
  priceFrom: boolean;
  image: Picture | null;
  hoverImage: Picture | null;
};

/** A card plus the facts the homepage filters and groups by. Never sent to the browser as is. */
export type CatalogueEntry = {
  card: ProductCard;
  categoryId: string | null;
  weaverId: string | null;
  fabric: string | null;
  region: string | null;
  occasion: string | null;
  publishedAt: Date | null;
  colours: { name: string; picture: Picture | null }[];
};

const picture = (image: PictureRow | undefined): Picture | null => toPicture(image, "homeCard");

/**
 * Every published, public product once per request. The homepage sections are
 * all views of this list, so a product is read once and shown consistently.
 */
export const getCatalogue = cache(() => loadCatalogue(publicProducts));

/** The member-only pieces, for a signed-in member. A guest is never given this list. */
export const getMemberCatalogue = cache(() => loadCatalogue({ status: "PUBLISHED", memberOnly: true }));

async function loadCatalogue(where: Prisma.ProductWhereInput): Promise<CatalogueEntry[]> {
  const rows = await getDb().product.findMany({
    where,
    orderBy: [{ publishedAt: "desc" }, { code: "asc" }],
    select: {
      id: true,
      code: true,
      slug: true,
      name: true,
      weave: true,
      state: true,
      fabric: true,
      region: true,
      occasion: true,
      categoryId: true,
      weaverId: true,
      publishedAt: true,
      weaver: { select: { name: true, slug: true } },
      variants: { where: { active: true }, select: { id: true, colour: true, pricePaise: true } },
      images: {
        orderBy: coverFirst,
        select: { baseKey: true, kinds: true, altText: true, variantId: true },
      },
    },
  });

  return rows
    .filter((p) => p.variants.length > 0)
    .map((p) => {
      const prices = p.variants.map((v) => v.pricePaise);
      const lowest = prices.reduce((a, b) => (b < a ? b : a));
      const cover = p.images.find((i) => i.variantId === null) ?? p.images[0];
      const hover = p.images.find((i) => i !== cover && i.variantId === null);
      const colours = new Map<string, Picture | null>();
      for (const v of p.variants) {
        if (!v.colour || colours.has(v.colour)) continue;
        colours.set(v.colour, picture(p.images.find((i) => i.variantId === v.id) ?? cover));
      }
      return {
        categoryId: p.categoryId,
        weaverId: p.weaverId,
        fabric: p.fabric,
        region: p.region,
        occasion: p.occasion,
        publishedAt: p.publishedAt,
        colours: [...colours].map(([name, pic]) => ({ name, picture: pic })),
        card: {
          id: p.id,
          code: p.code,
          slug: p.slug,
          href: productHref(p.slug),
          name: p.name,
          weave: p.weave,
          state: p.state,
          maker: p.weaver ? { name: p.weaver.name, href: weaverHref(p.weaver.slug) } : null,
          price: formatInr(lowest),
          priceFrom: prices.some((x) => x !== lowest),
          image: picture(cover),
          hoverImage: picture(hover),
        },
      };
    });
}

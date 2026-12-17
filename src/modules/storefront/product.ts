import "server-only";
import { cache } from "react";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { productsFor } from "@/modules/catalog/visibility";
import { termsInUse } from "@/modules/content/nav";
import { getCatalogue, type Picture, type ProductCard } from "./catalogue";
import { sizeUrl, toPicture } from "./picture";
import { stitchOptionsSchema, type StitchOptions } from "@/modules/cart/config";
import { weaverHref } from "@/modules/content/links";

export type StitchingOptions = StitchOptions;

const measurements = z.record(z.string(), z.number());

export type DetailVariant = {
  id: string;
  sku: string;
  colour: string;
  size: string;
  pricePaise: number;
  /** In quarter inches, by name: bust, waist, shoulder, length. */
  measurements: Record<string, number> | null;
};

/** A gallery picture: the page size, plus the larger sizes for the full-screen and zoom views. */
export type DetailImage = Picture & { variantId: string | null; role: "FRONT" | "DETAIL" | "OTHER"; fullUrl: string | null; zoomUrl: string | null };

export type ProductDetail = {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string | null;
  weave: string | null;
  state: string | null;
  region: string | null;
  fabric: string | null;
  occasion: string | null;
  craft: string | null;
  technique: string | null;
  materials: string | null;
  process: string | null;
  dimensions: string | null;
  care: string | null;
  specifications: string | null;
  neckline: string | null;
  sleeveStyle: string | null;
  backStyle: string | null;
  lining: string | null;
  closure: string | null;
  categoryTrail: { slug: string; name: string }[];
  variants: DetailVariant[];
  images: DetailImage[];
  /** Null when the product cannot be stitched. */
  stitching: StitchingOptions | null;
  /** Colours a custom piece can be made in; null when the product is not offered in a custom colour. */
  customColours: string[] | null;
  maker: {
    name: string;
    slug: string;
    href: string;
    location: string;
    state: string;
    story: string;
    study: Picture | null;
    shopHref: string;
  } | null;
  rating: { average: number; count: number } | null;
  /** True when staff switched try-on on and a try-on photo exists. */
  tryOn: boolean;
};

/** A public product by its address, or null when it does not exist or may not be shown. */
export const getProduct = cache(async (slug: string, isMember = false): Promise<ProductDetail | null> => {
  const db = getDb();
  const p = await db.product.findFirst({
    where: { ...productsFor(isMember), slug },
    include: {
      variants: { where: { active: true }, orderBy: [{ colour: "asc" }, { createdAt: "asc" }] },
      images: { orderBy: { position: "asc" } },
      weaver: { include: { portfolioItems: { orderBy: { position: "asc" }, take: 1 } } },
      category: { include: { parent: true } },
    },
  });
  if (!p || p.variants.length === 0) return null;

  const [reviews, palette] = await Promise.all([
    db.review.aggregate({ where: { productId: p.id, visible: true }, _avg: { rating: true }, _count: true }),
    p.customColourAllowed ? termsInUse("COLOUR") : Promise.resolve([]),
  ]);
  const options = p.stitchingAllowed ? stitchOptionsSchema.safeParse(p.stitchingOptions) : null;
  const study = p.weaver?.portfolioItems[0];

  return {
    id: p.id, code: p.code, slug: p.slug, name: p.name, description: p.description,
    weave: p.weave, state: p.state, region: p.region, fabric: p.fabric, occasion: p.occasion, craft: p.craft,
    technique: p.technique, materials: p.materials, process: p.process, dimensions: p.dimensions, care: p.care,
    specifications: p.specifications, neckline: p.neckline, sleeveStyle: p.sleeveStyle, backStyle: p.backStyle,
    lining: p.lining, closure: p.closure,
    categoryTrail: [p.category?.parent, p.category].flatMap((c) => (c ? [{ slug: c.slug, name: c.name }] : [])),
    variants: p.variants.map((v) => {
      const m = measurements.safeParse(v.measurements);
      return { id: v.id, sku: v.sku, colour: v.colour, size: v.size, pricePaise: Number(v.pricePaise), measurements: m.success ? m.data : null };
    }),
    images: p.images.flatMap((i) => {
      const pic = toPicture(i, "gallery");
      return pic ? [{ ...pic, variantId: i.variantId, role: i.role, fullUrl: sizeUrl(i, "fullscreen"), zoomUrl: sizeUrl(i, "zoom") }] : [];
    }),
    stitching: options?.success ? options.data : null,
    customColours: p.customColourAllowed ? palette.map((t) => t.name) : null,
    maker: p.weaver
      ? {
          name: p.weaver.name, slug: p.weaver.slug, href: weaverHref(p.weaver.slug), location: p.weaver.location,
          state: p.weaver.state, story: p.weaver.story,
          study: toPicture(study, "homeCard"),
          shopHref: `/products?artisan=${encodeURIComponent(p.weaver.slug)}`,
        }
      : null,
    tryOn: p.tryOnAllowed && p.images.some((i) => i.isTryOn && i.kinds.includes("TRY_ON")),
    rating: reviews._count > 0 && reviews._avg.rating !== null ? { average: reviews._avg.rating, count: reviews._count } : null,
  };
});

/** Other public products ranked by weave, then category, then fabric. The product itself is never shown. */
export async function getRelated(product: ProductDetail, count = 4): Promise<ProductCard[]> {
  const catalogue = await getCatalogue();
  const mine = catalogue.find((e) => e.card.id === product.id);
  const score = (e: (typeof catalogue)[number]) =>
    4 * Number(Boolean(product.weave) && e.card.weave === product.weave) +
    2 * Number(Boolean(mine?.categoryId) && e.categoryId === mine?.categoryId) +
    Number(Boolean(product.fabric) && e.fabric === product.fabric);
  return catalogue
    .filter((e) => e.card.id !== product.id)
    .map((e) => ({ e, s: score(e) }))
    .filter(({ s }) => s > 0)
    .sort((a, b) => b.s - a.s || a.e.card.code.localeCompare(b.e.card.code))
    .slice(0, count)
    .map(({ e }) => e.card);
}

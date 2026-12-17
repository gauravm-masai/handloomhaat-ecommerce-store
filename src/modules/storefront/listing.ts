import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { cache } from "react";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { formatInr } from "@/lib/money";
import { productsFor } from "@/modules/catalog/visibility";
import { getViewer } from "@/modules/marketing/visibility";
import { getAggregates } from "@/modules/reviews/service";
import { productHref, weaverHref } from "@/modules/content/links";
import { toPicture } from "./picture";
import type { Picture, ProductCard } from "./catalogue";
import {
  alternatives,
  buildFacets,
  compareSizes,
  filterProducts,
  matchingVariants,
  passes,
  pageOf,
  parseListingQuery,
  priceBands,
  sortProducts,
  type Constraint,
  type FacetGroup,
  type ListingProduct,
  type ListingQuery,
  type PriceBand,
} from "./listing-query";

/** A listing card: what a product card shows, plus what quick view needs. */
export type ListingCard = ProductCard & {
  description: string | null;
  fabric: string | null;
  colours: string[];
  sizes: string[];
  pictures: Picture[];
  /** From the visible reviews, as on the product page. Null when there are none. */
  rating: { average: number; count: number } | null;
};

type ImageRow = Picture & { variantId: string | null };

const DEFAULT_PAGE_SIZE = 24;
const DEFAULT_PRICE_BOUNDS = [2000, 5000, 10000];

const settingNumbers = z.array(z.number().int().positive());
const settingNumber = z.number().int().min(1).max(100);

/** Every public product with its variants, read once per request. The listing narrows it in memory. */
const load = cache(async () => {
  const db = getDb();
  // Members also find member-only pieces and collections; nobody else is sent them.
  const member = (await getViewer()).tier !== null;
  const [rows, categories, settings] = await Promise.all([
    db.product.findMany({
      where: productsFor(member),
      select: {
        id: true, code: true, slug: true, name: true, description: true, categoryId: true,
        weave: true, state: true, region: true, fabric: true, occasion: true, craft: true, publishedAt: true,
        weaver: { select: { slug: true, name: true } },
        collections: { where: member ? {} : { collection: { memberOnly: false } }, select: { position: true, collection: { select: { slug: true, name: true, position: true } } } },
        variants: { where: { active: true }, select: { id: true, sku: true, colour: true, size: true, pricePaise: true } },
        images: { orderBy: coverFirst, select: { baseKey: true, kinds: true, altText: true, variantId: true } },
      },
    }),
    db.category.findMany({ select: { id: true, slug: true, name: true, parentId: true } }),
    db.setting.findMany({ where: { key: { in: ["listing.priceBoundsInr", "listing.pageSize"] } } }),
  ]);

  const byId = new Map(categories.map((c) => [c.id, c]));
  const chain = (id: string | null) => {
    const slugs: string[] = [];
    for (let at = id ? byId.get(id) : undefined; at; at = at.parentId ? byId.get(at.parentId) : undefined) slugs.push(at.slug);
    return slugs;
  };

  const images = new Map<string, ImageRow[]>();
  const products: ListingProduct[] = [];
  for (const p of rows) {
    if (p.variants.length === 0) continue; // nothing to buy, so nothing to show
    images.set(
      p.id,
      p.images.flatMap((i) => {
        const pic = toPicture(i, "listing");
        return pic ? [{ ...pic, variantId: i.variantId }] : [];
      }),
    );
    products.push({
      id: p.id, code: p.code, slug: p.slug, name: p.name, description: p.description,
      categorySlugs: chain(p.categoryId),
      categoryName: p.categoryId ? (byId.get(p.categoryId)?.name ?? null) : null,
      collections: p.collections.sort((a, b) => a.collection.position - b.collection.position).map((c) => ({ slug: c.collection.slug, name: c.collection.name, position: c.position })),
      weave: p.weave, state: p.state, region: p.region, fabric: p.fabric, occasion: p.occasion, craft: p.craft,
      artisan: p.weaver,
      publishedAt: p.publishedAt?.getTime() ?? 0,
      variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, colour: v.colour, size: v.size, pricePaise: Number(v.pricePaise) })),
    });
  }

  const setting = (key: string) => settings.find((s) => s.key === key)?.value;
  const bounds = settingNumbers.safeParse(setting("listing.priceBoundsInr"));
  const size = settingNumber.safeParse(setting("listing.pageSize"));
  return {
    products,
    images,
    categories,
    bands: priceBands(bounds.success ? bounds.data : DEFAULT_PRICE_BOUNDS),
    pageSize: size.success ? size.data : DEFAULT_PAGE_SIZE,
  };
});

const picture = (i: ImageRow | undefined): Picture | null => {
  if (!i) return null;
  const { variantId: _variantId, ...rest } = i;
  void _variantId;
  return rest;
};

function toCard(product: ListingProduct, images: ImageRow[], query: ListingQuery): ListingCard {
  const matched = matchingVariants(product, query);
  const pool = (matched.length > 0 ? matched : product.variants).slice().sort((a, b) => a.pricePaise - b.pricePaise);
  const lead = pool[0];
  const own = images.filter((i) => i.variantId === lead.id);
  // The photograph of the variant that matched, then the product's own pictures.
  const shared = images.filter((i) => i.variantId === null);
  const gallery = [...own, ...shared, ...images.filter((i) => i.variantId !== null && i.variantId !== lead.id)];
  const cover = gallery[0];
  const hover = gallery[1];
  const chosen = (["colour", "size", "price"] as const).some((k) => query.facets[k].length > 0) || (matched.length > 0 && matched.length < product.variants.length);
  return {
    id: product.id,
    code: product.code,
    slug: product.slug,
    href: productHref(product.slug) + (chosen ? `?variant=${encodeURIComponent(lead.sku)}` : ""),
    name: product.name,
    weave: product.weave,
    state: product.state,
    maker: product.artisan ? { name: product.artisan.name, href: weaverHref(product.artisan.slug) } : null,
    price: formatInr(lead.pricePaise),
    priceFrom: pool.some((v) => v.pricePaise !== lead.pricePaise),
    image: picture(cover),
    hoverImage: picture(hover),
    description: product.description,
    fabric: product.fabric,
    colours: [...new Set(product.variants.map((v) => v.colour).filter(Boolean))],
    sizes: [...new Set(product.variants.map((v) => v.size).filter(Boolean))].sort(compareSizes),
    pictures: gallery.slice(0, 2).map((i) => ({ url: i.url, alt: i.alt })),
    rating: null,
  };
}

async function toCards(products: ListingProduct[], images: Map<string, ImageRow[]>, query: ListingQuery): Promise<ListingCard[]> {
  const ratings = await getAggregates(products.map((p) => p.id));
  return products.map((p) => ({ ...toCard(p, images.get(p.id) ?? [], query), rating: ratings.get(p.id) ?? null }));
}

/** Units sold, less cancellations, which is what "popularity" means (PRD-01 J05). */
async function unitsSold(): Promise<Map<string, number>> {
  const rows = await getDb().orderItem.groupBy({ by: ["productId"], _sum: { quantity: true, cancelledQuantity: true } });
  return new Map(rows.map((r) => [r.productId, (r._sum.quantity ?? 0) - (r._sum.cancelledQuantity ?? 0)]));
}

export type ListingContext = {
  /** What the page is about, when a search, collection, category or a single weave sets it. */
  subject: { kind: "search" | "collection" | "category" | "weave" | "fabric"; name: string; description: string | null } | null;
  /** Parent then child, for the breadcrumb. */
  categoryTrail: { slug: string; name: string }[];
};

export type Listing = {
  total: number;
  cards: ListingCard[];
  nextCursor: string | null;
  facets: FacetGroup[];
  bands: PriceBand[];
  collections: { slug: string; name: string }[];
  context: ListingContext;
  weaves: number;
  states: number;
  /** Offered, with what differs, only when nothing matches. */
  alternatives: { card: ListingCard; missed: Constraint[] }[];
  categories: { slug: string; name: string }[];
  /** A second photograph of the lead product, used behind the banner. */
  banner: Picture | null;
};

export async function getListing(query: ListingQuery): Promise<Listing> {
  const { products, images, categories, bands, pageSize } = await load();
  const matched = filterProducts(products, query);
  const sorted = sortProducts(matched, query, query.sort === "popular" ? await unitsSold() : undefined);
  const { shown, nextCursor } = pageOf(sorted, query.cursor, pageSize);
  const cards = await toCards(shown, images, query);
  const near = sorted.length === 0 ? alternatives(products, query) : [];
  // A near match is shown at its own price, not one narrowed by the wishes it misses.
  const nearCards = await toCards(near.map((n) => n.product), images, parseListingQuery({}));

  // Collections offered in the selector: those that hold products matching everything but the collection.
  const withoutCollection = filterProducts(products, { ...query, collection: null });
  const collections = new Map<string, string>();
  for (const p of withoutCollection) for (const c of p.collections) collections.set(c.slug, c.name);
  if (query.collection && !collections.has(query.collection)) {
    const known = products.flatMap((p) => p.collections).find((c) => c.slug === query.collection);
    if (known) collections.set(known.slug, known.name);
  }

  const category = query.category ? categories.find((c) => c.slug === query.category) : undefined;
  const parent = category?.parentId ? categories.find((c) => c.id === category.parentId) : undefined;
  const collection = query.collection ? [...collections].find(([slug]) => slug === query.collection) : undefined;

  let subject: ListingContext["subject"] = null;
  if (query.q) subject = { kind: "search", name: query.q, description: null };
  else if (collection) subject = { kind: "collection", name: collection[1], description: null };
  else if (category) subject = { kind: "category", name: category.name, description: null };
  else if (query.facets.weave.length === 1) {
    const term = await getDb().taxonomyTerm.findFirst({ where: { kind: "WEAVE", name: query.facets.weave[0] }, select: { description: true } });
    subject = { kind: "weave", name: query.facets.weave[0], description: term?.description ?? null };
  } else if (query.facets.fabric.length === 1) {
    // A single fabric ("Silk") gets its own heading instead of the generic one.
    subject = { kind: "fabric", name: `${query.facets.fabric[0]} handlooms`, description: null };
  }

  return {
    total: sorted.length,
    cards,
    nextCursor,
    facets: buildFacets(products, query, bands),
    bands,
    collections: [...collections].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name)),
    context: {
      subject,
      categoryTrail: [parent, category].flatMap((c) => (c ? [{ slug: c.slug, name: c.name }] : [])),
    },
    weaves: new Set(sorted.map((p) => p.weave).filter(Boolean)).size,
    states: new Set(sorted.map((p) => p.state).filter(Boolean)).size,
    alternatives: near.map((n, i) => ({ card: nearCards[i], missed: n.missed })),
    categories: categories
      .filter((c) => !c.parentId && products.some((p) => p.categorySlugs.includes(c.slug)))
      .map((c) => ({ slug: c.slug, name: c.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    banner: cards[0]?.pictures[1] ?? cards[0]?.pictures[0] ?? null,
  };
}

/** A listing card with the top-level category its "Recently viewed" filter groups by. */
export type RecentCard = ListingCard & { category: string };

/** The cards for these products, in the order asked for. Anything this visitor may not see is left out. */
export async function getCardsByIds(ids: string[]): Promise<RecentCard[]> {
  const { products, images, categories } = await load();
  const byId = new Map(products.map((p) => [p.id, p]));
  const query = parseListingQuery({});
  return ids.flatMap((id) => {
    const product = byId.get(id);
    if (!product) return [];
    const top = categories.find((c) => c.slug === product.categorySlugs.at(-1));
    return [{ ...toCard(product, images.get(id) ?? [], query), category: top?.name ?? "" }];
  });
}

/**
 * "You may also like" under the bag: pieces not already in it, those in a weave the shopper
 * is buying first, then the newest. Only what this visitor may see; nothing here changes the bag.
 */
export async function getBagSuggestions(inBag: { productIds: string[]; weaves: string[] }, count = 4): Promise<ListingCard[]> {
  const { products, images } = await load();
  const skip = new Set(inBag.productIds);
  const liked = new Set(inBag.weaves);
  const picked = products
    // A piece with no picture is not worth suggesting (it is also what a half-made test or draft record looks like).
    .filter((p) => !skip.has(p.id) && p.variants.length > 0 && (images.get(p.id)?.length ?? 0) > 0)
    .map((p) => ({ p, same: p.weave !== null && liked.has(p.weave) ? 1 : 0 }))
    .sort((a, b) => b.same - a.same || b.p.publishedAt - a.p.publishedAt)
    .slice(0, count)
    .map(({ p }) => p);
  return toCards(picked, images, parseListingQuery({}));
}

export type Suggestion = { id: string; name: string; price: string; image: Picture | null };

/** Names for the search box, from the same products and rules as the results. */
export async function getSuggestions(q: string, count = 5): Promise<{ total: number; items: Suggestion[] }> {
  const { products, images } = await load();
  const query = parseListingQuery({ q });
  if (!query.q) return { total: 0, items: [] };
  const sorted = sortProducts(filterProducts(products, query), query);
  return {
    total: sorted.length,
    items: sorted.slice(0, count).map((p) => {
      const card = toCard(p, images.get(p.id) ?? [], query);
      return { id: p.id, name: p.name, price: card.price, image: card.image };
    }),
  };
}

/** The visible catalogue as image search describes it to the AI. */
export async function getSearchCatalogue(): Promise<ListingProduct[]> {
  return (await load()).products;
}

/**
 * The cards for a reference picture: its picks, narrowed by the same words and
 * filters as any search, in similarity order unless another order is chosen.
 * A code this shopper may not see is simply absent.
 */
export async function getRankedCards(codes: string[], query: ListingQuery): Promise<ListingCard[]> {
  const { products, images } = await load();
  const byCode = new Map(products.map((p) => [p.code, p]));
  const picked = codes.flatMap((code) => byCode.get(code) ?? []).filter((p) => passes(p, query));
  const ordered = query.sort === "featured" ? picked : sortProducts(picked, query, query.sort === "popular" ? await unitsSold() : undefined);
  return toCards(ordered, images, query);
}

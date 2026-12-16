// The product listing's rules, with no database and no React, so they can be
// tested on their own. Filters live in the address, so a listing can be
// shared, bookmarked and restored by the Back button.
//
// Rules (LLD section 4, Discovery; PLP build guide):
//  - OR inside one filter, AND between filters.
//  - Size, colour and price are matched on the same active variant.
//  - Counts are of distinct products.
//  - A stable sort with the product id as the last tie-break.

export const FACET_KEYS = ["price", "weave", "fabric", "colour", "occasion", "size", "state", "region", "craft", "artisan"] as const;
export type FacetKey = (typeof FACET_KEYS)[number];

export const SORT_KEYS = ["featured", "price-asc", "price-desc", "name"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export type ListingQuery = {
  q: string;
  category: string | null;
  collection: string | null;
  facets: Record<FacetKey, string[]>;
  sort: SortKey;
  /** The id of the last product already shown. Everything up to it, and one more page, is shown. */
  cursor: string | null;
};

export type ListingVariant = { id: string; sku: string; colour: string; size: string; pricePaise: number };

export type ListingProduct = {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string | null;
  /** The product's category and every parent above it, as slugs. */
  categorySlugs: string[];
  categoryName: string | null;
  /** `position` is where the product sits in that collection. */
  collections: { slug: string; name: string; position?: number }[];
  weave: string | null;
  state: string | null;
  region: string | null;
  fabric: string | null;
  occasion: string | null;
  craft: string | null;
  artisan: { slug: string; name: string } | null;
  publishedAt: number;
  variants: ListingVariant[];
};

/** A price band in whole rupees. `to` is exclusive; null means no upper limit. */
export type PriceBand = { from: number; to: number | null };

const MAX_VALUE_LENGTH = 80;
const MAX_VALUES = 24;

type Raw = Record<string, string | string[] | undefined>;

const all = (value: string | string[] | undefined): string[] =>
  (Array.isArray(value) ? value : value === undefined ? [] : [value])
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v.length <= MAX_VALUE_LENGTH);

const one = (value: string | string[] | undefined): string | null => all(value)[0] ?? null;

/** A band is written "from-to" in rupees, such as "2000-5000" or "10000-". Anything else is dropped. */
export function parseBand(text: string): PriceBand | null {
  const match = /^(\d{1,9})-(\d{1,9})?$/.exec(text);
  if (!match) return null;
  const from = Number(match[1]);
  const to = match[2] === undefined ? null : Number(match[2]);
  return to !== null && to <= from ? null : { from, to };
}

export const bandKey = (band: PriceBand) => `${band.from}-${band.to ?? ""}`;

/** Reads the address. Unknown or malformed values are ignored, never an error. */
export function parseListingQuery(raw: Raw): ListingQuery {
  const facets = Object.fromEntries(
    FACET_KEYS.map((key) => {
      const values = [...new Set(all(raw[key]))].slice(0, MAX_VALUES);
      return [key, key === "price" ? values.filter((v) => parseBand(v)) : values];
    }),
  ) as Record<FacetKey, string[]>;
  const sort = one(raw.sort);
  return {
    q: (one(raw.q) ?? "").replace(/\s+/g, " "),
    category: one(raw.category),
    collection: one(raw.collection),
    facets,
    sort: (SORT_KEYS as readonly string[]).includes(sort ?? "") ? (sort as SortKey) : "featured",
    cursor: one(raw.cursor),
  };
}

/** The address for a query. Defaults are left out so the address stays short. */
export function listingHref(path: string, query: ListingQuery, withCursor = false): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.collection) params.set("collection", query.collection);
  for (const key of FACET_KEYS) for (const value of query.facets[key]) params.append(key, value);
  if (query.sort !== "featured") params.set("sort", query.sort);
  if (withCursor && query.cursor) params.set("cursor", query.cursor);
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export const hasFilters = (query: ListingQuery) =>
  Boolean(query.q || query.category || query.collection) || FACET_KEYS.some((k) => query.facets[k].length > 0);

// ── Matching ───────────────────────────────────────────────────────────────

const PRODUCT_FACETS = ["weave", "fabric", "occasion", "state", "region", "craft"] as const;

function productValue(product: ListingProduct, key: FacetKey): string | null {
  switch (key) {
    case "artisan":
      return product.artisan?.slug ?? null;
    case "weave":
    case "fabric":
    case "occasion":
    case "state":
    case "region":
    case "craft":
      return product[key];
    default:
      return null;
  }
}

const inBand = (paise: number, band: PriceBand) => paise >= band.from * 100 && (band.to === null || paise < band.to * 100);

/** Does this one variant satisfy the colour, size and price filters, apart from `skip`? */
function variantOk(variant: ListingVariant, facets: Record<FacetKey, string[]>, skip?: FacetKey): boolean {
  if (skip !== "colour" && facets.colour.length > 0 && !facets.colour.includes(variant.colour)) return false;
  if (skip !== "size" && facets.size.length > 0 && !facets.size.includes(variant.size)) return false;
  if (skip !== "price" && facets.price.length > 0) {
    const bands = facets.price.flatMap((p) => parseBand(p) ?? []);
    if (!bands.some((b) => inBand(variant.pricePaise, b))) return false;
  }
  return true;
}

/** The variants that satisfy the colour, size and price filters together. */
export function matchingVariants(product: ListingProduct, facets: Record<FacetKey, string[]>, skip?: FacetKey): ListingVariant[] {
  return product.variants.filter((v) => variantOk(v, facets, skip));
}

const tokens = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

function haystack(p: ListingProduct): string {
  return [
    p.name, p.code, p.categoryName, p.weave, p.fabric, p.state, p.region, p.occasion, p.craft, p.artisan?.name,
    ...p.collections.map((c) => c.name),
    ...new Set(p.variants.map((v) => v.colour)),
  ].filter(Boolean).join(" ").toLowerCase();
}

/** Scope: the parts of a query that narrow what the facets are drawn from (search, category, collection). */
export function inScope(product: ListingProduct, query: ListingQuery): boolean {
  if (query.category && !product.categorySlugs.includes(query.category)) return false;
  if (query.collection && !product.collections.some((c) => c.slug === query.collection)) return false;
  if (query.q) {
    const text = haystack(product);
    if (!tokens(query.q).every((t) => text.includes(t))) return false;
  }
  return true;
}

/** Every filter except `skip`, which is how a facet's own counts are worked out. */
export function passes(product: ListingProduct, query: ListingQuery, skip?: FacetKey): boolean {
  if (!inScope(product, query)) return false;
  for (const key of PRODUCT_FACETS) {
    if (key === skip) continue;
    const wanted = query.facets[key];
    if (wanted.length > 0 && !wanted.includes(productValue(product, key) ?? "")) return false;
  }
  if (skip !== "artisan" && query.facets.artisan.length > 0 && !query.facets.artisan.includes(product.artisan?.slug ?? "")) return false;
  const variantFilters = (["colour", "size", "price"] as const).some((k) => k !== skip && query.facets[k].length > 0);
  return !variantFilters || product.variants.some((v) => variantOk(v, query.facets, skip));
}

export const filterProducts = (products: ListingProduct[], query: ListingQuery) => products.filter((p) => passes(p, query));

// ── Facets ─────────────────────────────────────────────────────────────────

export type FacetOption = { value: string; label: string; count: number; selected: boolean };
export type FacetGroup = { key: FacetKey; options: FacetOption[] };

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

/** S, M, L, XL, then numbers (blouse sizes) from small to large, then anything else by name. */
export function compareSizes(a: string, b: string): number {
  const rank = (s: string) => {
    const word = SIZE_ORDER.indexOf(s.toUpperCase());
    if (word >= 0) return [0, word] as const;
    const n = Number(s);
    return Number.isFinite(n) ? ([1, n] as const) : ([2, 0] as const);
  };
  const [ga, na] = rank(a);
  const [gb, nb] = rank(b);
  return ga - gb || na - nb || a.localeCompare(b);
}

/**
 * Bands from the boundaries in settings: with 2000 and 5000 they are
 * under 2000, 2000 to under 5000, and 5000 and above.
 */
export function priceBands(boundsInr: number[]): PriceBand[] {
  const bounds = [...new Set(boundsInr.filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
  return [0, ...bounds].map((from, i) => ({ from, to: bounds[i] ?? null }));
}

/**
 * The options for each facet. The values come from the products in scope
 * (search, category and collection), and each count is the number of products
 * that would remain if that value were added to the other chosen filters.
 */
export function buildFacets(products: ListingProduct[], query: ListingQuery, bands: PriceBand[]): FacetGroup[] {
  const scope = products.filter((p) => inScope(p, query));
  const groups: FacetGroup[] = [];

  for (const key of FACET_KEYS) {
    const others = scope.filter((p) => passes(p, query, key));
    const selected = new Set(query.facets[key]);
    const counts = new Map<string, number>();
    const bump = (value: string) => counts.set(value, (counts.get(value) ?? 0) + 1);

    for (const p of others) {
      if (key === "price") {
        const keys = new Set(bands.filter((b) => p.variants.some((v) => variantOk(v, query.facets, "price") && inBand(v.pricePaise, b))).map(bandKey));
        keys.forEach(bump);
      } else if (key === "colour" || key === "size") {
        const values = new Set(p.variants.filter((v) => variantOk(v, query.facets, key)).map((v) => v[key]).filter(Boolean));
        values.forEach(bump);
      } else {
        const value = productValue(p, key);
        if (value) bump(value);
      }
    }

    let values: string[];
    if (key === "price") {
      // Bands that hold products anywhere in scope; the chosen ones always stay.
      const present = new Set(scope.flatMap((p) => bands.filter((b) => p.variants.some((v) => inBand(v.pricePaise, b))).map(bandKey)));
      values = bands.map(bandKey).filter((v) => present.has(v) || selected.has(v));
    } else {
      const seen = new Set<string>(selected);
      for (const p of scope) {
        if (key === "colour" || key === "size") p.variants.forEach((v) => v[key] && seen.add(v[key]));
        else {
          const value = productValue(p, key);
          if (value) seen.add(value);
        }
      }
      // An artisan is listed by name, not by the slug used in the address.
      values = [...seen].sort(
        key === "size" ? compareSizes
        : key === "artisan" ? (a, b) => artisanName(scope, a).localeCompare(artisanName(scope, b))
        : (a, b) => a.localeCompare(b),
      );
    }
    groups.push({
      key,
      options: values.map((value) => ({
        value,
        label: key === "artisan" ? artisanName(scope, value) : value,
        count: counts.get(value) ?? 0,
        selected: selected.has(value),
      })),
    });
  }
  return groups.filter((g) => g.options.length > 0);
}

const artisanName = (products: ListingProduct[], slug: string) =>
  products.find((p) => p.artisan?.slug === slug)?.artisan?.name ?? slug;

// ── Order and pages ────────────────────────────────────────────────────────

/** The price shown for a product: the lowest among the variants that match the filters. */
export function displayPaise(product: ListingProduct, query: ListingQuery): number {
  const variants = matchingVariants(product, query.facets);
  const pool = variants.length > 0 ? variants : product.variants;
  return pool.reduce((low, v) => (v.pricePaise < low ? v.pricePaise : low), pool[0]?.pricePaise ?? 0);
}

export function sortProducts(products: ListingProduct[], query: ListingQuery): ListingProduct[] {
  const price = (p: ListingProduct) => displayPaise(p, query);
  const byId = (a: ListingProduct, b: ListingProduct) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const order: Record<SortKey, (a: ListingProduct, b: ListingProduct) => number> = {
    featured: (a, b) => b.publishedAt - a.publishedAt || a.code.localeCompare(b.code),
    "price-asc": (a, b) => price(a) - price(b),
    "price-desc": (a, b) => price(b) - price(a),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  // Inside a collection, "featured" is the order the Catalog Manager gave it.
  const place = (p: ListingProduct) => p.collections.find((c) => c.slug === query.collection)?.position ?? Number.MAX_SAFE_INTEGER;
  const curated = query.sort === "featured" && query.collection ? (a: ListingProduct, b: ListingProduct) => place(a) - place(b) : () => 0;
  return [...products].sort((a, b) => curated(a, b) || order[query.sort](a, b) || byId(a, b));
}

/** The first page, or, with a cursor, everything up to it plus one more page. */
export function pageOf<T extends { id: string }>(sorted: T[], cursor: string | null, size: number): { shown: T[]; nextCursor: string | null } {
  const at = cursor ? sorted.findIndex((p) => p.id === cursor) : -1;
  const end = (at >= 0 ? at + 1 : 0) + size;
  const shown = sorted.slice(0, end);
  return { shown, nextCursor: end < sorted.length ? shown[shown.length - 1].id : null };
}

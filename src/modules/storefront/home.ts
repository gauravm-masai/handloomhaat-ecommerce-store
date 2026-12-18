import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { categoryHref, parseTermRef, termHref, termPageHref, weaverHref, type TermKind } from "@/modules/content/links";
import { mediaUrl } from "@/modules/content/media";
import { toPicture } from "./picture";
import { chipsThatFit } from "./chips";
import { termsInUse } from "@/modules/content/nav";
import { getCatalogue, type CatalogueEntry, type Picture, type ProductCard } from "./catalogue";
import { getRankedCards, type ListingCard } from "./listing";
import { categoryRank, parseListingQuery } from "./listing-query";

const SLOT = {
  weaves: "home.weaves",
  fabrics: "home.fabrics",
  picks: "home.editors-picks",
  categories: "home.categories",
  stylist: "home.stylist",
  maker: "home.maker",
} as const;

const placements = cache(async (slot: string) =>
  getDb().placement.findMany({ where: { slot, active: true }, orderBy: [{ position: "asc" }, { id: "asc" }] }),
);

/**
 * The catalogue in the shop's category order (decisions.md, "Category order in listings"): silk sarees,
 * silk cotton sarees, cotton sarees, then the rest. Newest first inside each group. A stable sort keeps that.
 */
const inCategoryOrder = cache(async (): Promise<CatalogueEntry[]> => {
  const [catalogue, categories] = await Promise.all([
    getCatalogue(),
    getDb().category.findMany({ select: { id: true, slug: true, parentId: true } }),
  ]);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const slugsOf = (id: string | null) => {
    const slugs: string[] = [];
    for (let at = id ? byId.get(id) : undefined; at; at = at.parentId ? byId.get(at.parentId) : undefined) slugs.push(at.slug);
    return slugs;
  };
  return catalogue
    .map((entry) => ({ entry, rank: categoryRank({ categorySlugs: slugsOf(entry.categoryId) }) }))
    .sort((a, b) => a.rank - b.rank)
    .map((r) => r.entry);
});

const coverOf = (entries: CatalogueEntry[]): Picture | null => entries.find((e) => e.card.image)?.card.image ?? null;

async function termPicture(
  term: { media: { objectKey: string; altText: string } | null },
  fallback: Picture | null,
): Promise<Picture | null> {
  return term.media ? { url: mediaUrl(term.media.objectKey), alt: term.media.altText } : fallback;
}

const withMedia = cache(async (kind: TermKind) => {
  const used = await termsInUse(kind);
  const media = await getDb().taxonomyTerm.findMany({
    where: { id: { in: used.map((t) => t.id) } },
    include: { media: true },
  });
  const byId = new Map(media.map((m) => [m.id, m.media]));
  return used.map((t) => ({ ...t, media: byId.get(t.id) ?? null }));
});

// ── Weave and fabric ───────────────────────────────────────────────────────

export type TextileTile = {
  name: string;
  /** The state of the first matching product; a weave belongs to one place. */
  origin: string | null;
  pieces: number;
  description: string | null;
  image: Picture | null;
  shopHref: string;
  craftHref: string;
};

async function textileTiles(slot: string): Promise<TextileTile[]> {
  const [rows, catalogue] = await Promise.all([placements(slot), getCatalogue()]);
  const tiles: TextileTile[] = [];
  for (const row of rows) {
    const ref = parseTermRef(row.targetRef);
    if (!ref || (ref.kind !== "WEAVE" && ref.kind !== "FABRIC")) continue;
    const term = (await withMedia(ref.kind)).find((t) => t.name === ref.name);
    if (!term) continue; // hidden, or no longer on sale
    const matching = catalogue.filter((e) => (ref.kind === "WEAVE" ? e.card.weave : e.fabric) === ref.name);
    tiles.push({
      name: term.name,
      origin: ref.kind === "WEAVE" ? (matching[0]?.card.state ?? null) : null,
      pieces: matching.length,
      description: term.description,
      image: await termPicture(term, coverOf(matching)),
      shopHref: termHref(ref.kind, term.name),
      craftHref: termPageHref(ref.kind, term.slug),
    });
  }
  return tiles;
}

export const getWeaveTiles = cache(() => textileTiles(SLOT.weaves));
export const getFabricTiles = cache(() => textileTiles(SLOT.fabrics));

// ── In the shop ────────────────────────────────────────────────────────────

const SHOP_COUNT = 4;

/** The same cards the shop page uses, so Quick view has its pictures, sizes and colours. Order is kept. */
const forQuickView = (cards: ProductCard[]): Promise<ListingCard[]> => getRankedCards(cards.map((c) => c.code), parseListingQuery({}));

export async function getNewArrivals(): Promise<ListingCard[]> {
  return forQuickView((await inCategoryOrder()).slice(0, SHOP_COUNT).map((e) => e.card));
}

export async function getEditorsPicks(): Promise<ListingCard[]> {
  const [rows, catalogue] = await Promise.all([placements(SLOT.picks), getCatalogue()]);
  const byCode = new Map(catalogue.map((e) => [e.card.code, e.card]));
  return forQuickView(
    rows
      .filter((r) => r.targetType === "product")
      .flatMap((r) => byCode.get(r.targetRef) ?? [])
      .slice(0, SHOP_COUNT),
  );
}

// ── Categories ─────────────────────────────────────────────────────────────

export type CategoryTile = { name: string; href: string; pieces: number; image: Picture | null };

export async function getCategoryTiles(): Promise<CategoryTile[]> {
  const [rows, categories, catalogue] = await Promise.all([
    placements(SLOT.categories),
    getDb().category.findMany({ select: { id: true, slug: true, name: true, parentId: true } }),
    getCatalogue(),
  ]);
  const tiles: CategoryTile[] = [];
  for (const row of rows) {
    const category = categories.find((c) => c.slug === row.targetRef);
    if (!category) continue;
    // The tile covers the whole branch: "Sarees" includes silk, cotton and silk cotton sarees.
    const branch = new Set([category.id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const c of categories) {
        if (c.parentId && branch.has(c.parentId) && !branch.has(c.id)) {
          branch.add(c.id);
          grew = true;
        }
      }
    }
    const inside = catalogue.filter((e) => e.categoryId && branch.has(e.categoryId));
    if (inside.length === 0) continue; // only categories with products
    tiles.push({ name: category.name, href: categoryHref(category.slug), pieces: inside.length, image: coverOf(inside) });
  }
  return tiles;
}

// ── Stylist band ───────────────────────────────────────────────────────────

export async function getStylistImage(): Promise<Picture | null> {
  const [rows, catalogue] = await Promise.all([placements(SLOT.stylist), getCatalogue()]);
  const code = rows.find((r) => r.targetType === "product")?.targetRef;
  return catalogue.find((e) => e.card.code === code)?.card.image ?? null;
}

// ── Occasions ──────────────────────────────────────────────────────────────

export type OccasionPanel = {
  name: string;
  description: string | null;
  image: Picture | null;
  pieces: number;
  lead: ProductCard | null;
  shopHref: string;
};

export async function getOccasions(): Promise<OccasionPanel[]> {
  const [terms, catalogue] = await Promise.all([withMedia("OCCASION"), getCatalogue()]);
  return Promise.all(
    terms.map(async (term) => {
      const matching = catalogue.filter((e) => e.occasion === term.name);
      return {
        name: term.name,
        description: term.description,
        image: await termPicture(term, coverOf(matching)),
        pieces: matching.length,
        lead: matching[0]?.card ?? null,
        shopHref: termHref("OCCASION", term.name),
      };
    }),
  );
}

// ── Regions ────────────────────────────────────────────────────────────────

export type RegionPanel = {
  name: string;
  description: string | null;
  image: Picture | null;
  weaves: string[];
  /** Where the state's marker sits on the outline map, in percent. */
  marker: { x: number; y: number } | null;
  makers: { name: string; href: string }[];
  pieces: number;
  shopHref: string;
};

export async function getRegions(): Promise<RegionPanel[]> {
  const [terms, catalogue, weavers] = await Promise.all([
    withMedia("STATE"),
    inCategoryOrder(),
    getDb().weaver.findMany({ select: { id: true, name: true, slug: true, state: true } }),
  ]);
  return Promise.all(
    terms.map(async (term) => {
      const matching = catalogue.filter((e) => e.card.state === term.name);
      const makerIds = new Set(matching.map((e) => e.weaverId));
      return {
        name: term.name,
        description: term.description,
        image: await termPicture(term, coverOf(matching)),
        marker: term.mapX !== null && term.mapY !== null ? { x: term.mapX, y: term.mapY } : null,
        weaves: [...new Set(matching.flatMap((e) => (e.card.weave ? [e.card.weave] : [])))],
        makers: weavers
          .filter((w) => makerIds.has(w.id))
          .map((w) => ({ name: w.name, href: weaverHref(w.slug) })),
        pieces: matching.length,
        shopHref: termHref("STATE", term.name),
      };
    }),
  );
}

// ── Colours ────────────────────────────────────────────────────────────────

export type ColourPanel = { name: string; swatch: Picture | null; lead: ProductCard | null; leadImage: Picture | null; pieces: number; shopHref: string };

// One row of chips at the narrowest desktop width (the content is about 1,100px wide there).
const COLOUR_ROW_PX = 1100;

/** The colours with the most products, as many as fit on one line. The rest are one click away under "All colours". */
export async function getColours(): Promise<ColourPanel[]> {
  const [terms, catalogue] = await Promise.all([withMedia("COLOUR"), getCatalogue()]);
  const ranked = terms
    .map((term) => ({ term, matching: catalogue.filter((e) => e.colours.some((c) => c.name === term.name)) }))
    .filter((c) => c.matching.length > 0)
    .sort((a, b) => b.matching.length - a.matching.length || a.term.name.localeCompare(b.term.name));
  const shown = ranked.slice(0, chipsThatFit(ranked.map((c) => c.term.name), COLOUR_ROW_PX));
  return shown.map(({ term, matching }) => {
    const lead = matching[0];
    const picture = lead?.colours.find((c) => c.name === term.name)?.picture ?? null;
    return {
      name: term.name,
      swatch: term.media ? { url: mediaUrl(term.media.objectKey), alt: term.media.altText } : picture,
      lead: lead?.card ?? null,
      leadImage: picture,
      pieces: matching.length,
      shopHref: termHref("COLOUR", term.name),
    };
  });
}

// ── Behind the loom ────────────────────────────────────────────────────────

export type MakerStory = {
  name: string;
  location: string;
  state: string;
  story: string;
  image: Picture | null;
  href: string;
};

export async function getMakerStory(): Promise<MakerStory | null> {
  const rows = await placements(SLOT.maker);
  for (const row of rows.filter((r) => r.targetType === "weaver")) {
    const weaver = await getDb().weaver.findUnique({
      where: { code: row.targetRef },
      include: {
        portfolioItems: { orderBy: { position: "asc" }, take: 1 },
        _count: { select: { products: { where: publicProducts } } },
      },
    });
    if (!weaver || weaver._count.products === 0) continue;
    const study = weaver.portfolioItems[0];
    return {
      name: weaver.name,
      location: weaver.location,
      state: weaver.state,
      story: weaver.story,
      image: toPicture(study, "homeCard"),
      href: weaverHref(weaver.slug),
    };
  }
  return null;
}

// ── Page layout ────────────────────────────────────────────────────────────

export async function getHomeSections(): Promise<string[]> {
  const rows = await getDb().homeSection.findMany({
    where: { visible: true },
    orderBy: [{ position: "asc" }, { key: "asc" }],
  });
  return rows.map((r) => r.key);
}


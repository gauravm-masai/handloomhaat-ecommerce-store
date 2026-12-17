import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { slugify } from "@/modules/catalog/import/slug";
import { weaverHref } from "@/modules/content/links";
import { getCatalogue, type ProductCard } from "@/modules/storefront/catalogue";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { hiddenContent } from "@/modules/marketing/visibility";
import { isLive, matchesHeritage, type HeritageQuery, type PieceChoice, type StoryKindName } from "./rules";

// What a shopper may read. Every list starts from the same two rules: the item
// is published inside its dates, and a linked product is one a visitor may see
// (LLD section 4, Discovery). A product that drops out takes only its own card
// and photographs; the article or look stays readable.

const imageSelect = { orderBy: coverFirst, select: { baseKey: true, kinds: true, altText: true } } as const;

type Photos = { cover: Picture | null; detail: Picture | null; study: Picture | null };

/** The photographs of the given public products, and the first textile study of their weaver. */
async function loadPhotos(productIds: string[]): Promise<Map<string, Photos>> {
  if (productIds.length === 0) return new Map();
  const rows = await getDb().product.findMany({
    where: { ...publicProducts, id: { in: productIds } },
    select: { id: true, images: imageSelect, weaver: { select: { portfolioItems: { orderBy: { position: "asc" }, take: 1, select: { baseKey: true, kinds: true, altText: true } } } } },
  });
  return new Map(
    rows.map((p) => [
      p.id,
      {
        cover: toPicture(p.images[0], "gallery"),
        detail: toPicture(p.images[1] ?? p.images[0], "gallery"),
        study: toPicture(p.weaver?.portfolioItems[0], "gallery"),
      },
    ]),
  );
}

const cardMap = async () => new Map((await getCatalogue()).map((e) => [e.card.id, e]));

// ───────────── Stories ─────────────

export type StoryCard = {
  slug: string;
  href: string;
  kind: StoryKindName;
  title: string;
  standfirst: string;
  /** The state of the linked product, when it may be shown. */
  place: string | null;
  image: Picture | null;
};

export const storyHref = (slug: string) => `/stories/${encodeURIComponent(slug)}`;

async function liveStories() {
  const now = new Date();
  const rows = await getDb().story.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ position: "asc" }, { title: "asc" }],
  });
  const hidden = await hiddenContent();
  return rows.filter((r) => isLive(r, now) && !hidden.has(`article:${r.id}`));
}

async function toCards(rows: Awaited<ReturnType<typeof liveStories>>): Promise<StoryCard[]> {
  const [photos, cards] = await Promise.all([loadPhotos(rows.flatMap((r) => (r.productId ? [r.productId] : []))), cardMap()]);
  return rows.map((r) => {
    const p = r.productId ? photos.get(r.productId) : undefined;
    const maker = r.kind === "MAKER" ? p?.study : null;
    return {
      slug: r.slug,
      href: storyHref(r.slug),
      kind: r.kind,
      title: r.title,
      standfirst: r.standfirst,
      place: (r.productId ? cards.get(r.productId)?.card.state : null) ?? null,
      image: maker ?? p?.detail ?? null,
    };
  });
}

/** The featured story and the rest, optionally of one kind. With no filter the featured story is not repeated in the list. */
export const getStories = cache(async (kind: StoryKindName | null): Promise<{ featured: StoryCard | null; stories: StoryCard[]; total: number; kinds: StoryKindName[] }> => {
  const rows = await liveStories();
  const cards = await toCards(rows);
  const featuredRow = rows.find((r) => r.featured) ?? rows[0];
  const featured = cards.find((c) => c.slug === featuredRow?.slug) ?? null;
  const list = kind ? cards.filter((c) => c.kind === kind) : cards.filter((c) => c.slug !== featured?.slug);
  // Only kinds with a published story, so a filter never leads to an empty list.
  return { featured, stories: list, total: cards.length, kinds: [...new Set(cards.map((c) => c.kind))] };
});

export type StoryPage = StoryCard & {
  heading: string;
  bodyOne: string;
  bodyTwo: string;
  /** A large picture and the pair shown inside the article. Any of them can be missing. */
  pair: [Picture | null, Picture | null];
  caption: string | null;
  maker: { name: string; href: string; location: string; state: string; story: string } | null;
  product: ProductCard | null;
  craft: { name: string; href: string } | null;
  look: { title: string; href: string } | null;
  related: StoryCard[];
};

export const getStory = cache(async (slug: string): Promise<StoryPage | null> => {
  const rows = await liveStories();
  const row = rows.find((r) => r.slug === slug);
  if (!row) return null;
  const [card] = await toCards([row]);
  const [photos, entry, others, maker, looks] = await Promise.all([
    loadPhotos(row.productId ? [row.productId] : []),
    row.productId ? cardMap().then((m) => m.get(row.productId as string)) : undefined,
    toCards(rows.filter((r) => r.slug !== slug).slice(0, 3)),
    row.productId
      ? getDb().product.findFirst({ where: { ...publicProducts, id: row.productId }, select: { weave: true, fabric: true, weaver: { select: { name: true, slug: true, location: true, state: true, story: true } } } })
      : null,
    getDb().look.findMany({ where: { storyId: row.id, status: "PUBLISHED" }, orderBy: { position: "asc" }, select: { slug: true, title: true, status: true, startsAt: true, endsAt: true } }),
  ]);
  const look = looks.find((l) => isLive(l, new Date()));
  const photo = row.productId ? photos.get(row.productId) : undefined;
  return {
    ...card,
    heading: row.heading,
    bodyOne: row.bodyOne,
    bodyTwo: row.bodyTwo,
    pair: [photo?.cover ?? null, photo?.detail ?? null],
    caption: entry ? [entry.card.name, maker?.fabric].filter(Boolean).join(" · ") : null,
    maker: maker?.weaver ? { name: maker.weaver.name, href: weaverHref(maker.weaver.slug), location: maker.weaver.location, state: maker.weaver.state, story: maker.weaver.story } : null,
    product: entry?.card ?? null,
    craft: maker?.weave ? { name: maker.weave, href: craftHref(slugify(maker.weave)) } : null,
    look: look ? { title: look.title, href: lookHref(look.slug) } : null,
    related: others,
  };
});

// ───────────── Cultural heritage ─────────────

export const craftHref = (slug: string) => `/weaves/${encodeURIComponent(slug)}`;

export type CraftSummary = {
  slug: string;
  name: string;
  description: string | null;
  states: string[];
  towns: string[];
  regions: string[];
  techniques: string[];
  fabrics: string[];
  makers: string[];
  pieces: number;
  image: Picture | null;
};

const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, "en"));

type CraftRow = {
  id: string;
  code: string;
  weave: string | null;
  state: string | null;
  region: string | null;
  fabric: string | null;
  technique: string | null;
  process: string | null;
  materials: string | null;
  care: string | null;
  weaver: { name: string; slug: string; location: string; story: string } | null;
  images: { baseKey: string; kinds: string[]; altText: string }[];
};

/** Every weave with at least one visible product, built from the catalogue. Nothing is typed here twice. */
const loadCrafts = cache(async () => {
  const db = getDb();
  const [products, terms] = await Promise.all([
    db.product.findMany({
      where: { ...publicProducts, weave: { not: null } },
      orderBy: { code: "asc" },
      select: {
        id: true, code: true, weave: true, state: true, region: true, fabric: true, technique: true, process: true, materials: true, care: true,
        weaver: { select: { name: true, slug: true, location: true, story: true } },
        images: imageSelect,
      },
    }),
    db.taxonomyTerm.findMany({ where: { kind: "WEAVE", visible: true }, select: { name: true, slug: true, description: true, position: true } }),
  ]);
  const termByName = new Map(terms.map((t) => [t.name, t]));
  const groups = new Map<string, CraftRow[]>();
  for (const p of products as CraftRow[]) {
    if (!p.weave) continue;
    groups.set(p.weave, [...(groups.get(p.weave) ?? []), p]);
  }
  const crafts = [...groups.entries()].map(([name, rows]) => {
    const term = termByName.get(name);
    const detail = rows.find((r) => r.images.length > 0);
    const summary: CraftSummary = {
      slug: term?.slug ?? slugify(name),
      name,
      description: term?.description ?? null,
      states: unique(rows.map((r) => r.state)),
      towns: unique(rows.map((r) => r.weaver?.location)),
      regions: unique(rows.map((r) => r.region)),
      techniques: unique(rows.map((r) => r.technique)),
      fabrics: unique(rows.map((r) => r.fabric)),
      makers: unique(rows.map((r) => r.weaver?.name)),
      pieces: rows.length,
      image: detail ? toPicture(detail.images[1] ?? detail.images[0], "homeCard") : null,
    };
    return { summary, rows, position: term?.position ?? 1000 };
  });
  return crafts.sort((a, b) => a.position - b.position || a.summary.name.localeCompare(b.summary.name, "en"));
});

export type HeritageIndex = { crafts: CraftSummary[]; total: number; states: string[] };

export async function getHeritage(query: HeritageQuery): Promise<HeritageIndex> {
  const all = (await loadCrafts()).map((c) => c.summary);
  const crafts = all.filter((c) => matchesHeritage({ name: c.name, states: c.states, towns: c.towns, regions: c.regions, techniques: c.techniques, makers: c.makers }, query));
  return { crafts, total: all.length, states: unique(all.flatMap((c) => c.states)) };
}

export type CraftPage = CraftSummary & {
  process: string | null;
  materials: string | null;
  care: string | null;
  makerProfiles: { name: string; href: string; location: string; story: string }[];
  /** The piece the page links to: the first product of this weave. */
  product: ProductCard | null;
  stories: StoryCard[];
};

export const getCraft = cache(async (slug: string): Promise<CraftPage | null> => {
  const craft = (await loadCrafts()).find((c) => c.summary.slug === slug);
  if (!craft) return null;
  const cards = await getCatalogue();
  const byId = new Map(cards.map((e) => [e.card.id, e.card]));
  const described = craft.rows.find((r) => r.process || r.materials) ?? craft.rows[0];
  const ids = new Set(craft.rows.map((r) => r.id));
  const related = (await liveStories()).filter((s) => s.productId && ids.has(s.productId));
  const makers = new Map<string, { name: string; href: string; location: string; story: string }>();
  for (const r of craft.rows) if (r.weaver && !makers.has(r.weaver.slug)) makers.set(r.weaver.slug, { name: r.weaver.name, href: weaverHref(r.weaver.slug), location: r.weaver.location, story: r.weaver.story });
  return {
    ...craft.summary,
    process: described?.process ?? null,
    materials: described?.materials ?? null,
    care: described?.care ?? null,
    makerProfiles: [...makers.values()],
    product: craft.rows.map((r) => byId.get(r.id)).find(Boolean) ?? null,
    stories: await toCards(related),
  };
});

export type RegionSummary = { name: string; description: string | null; weaves: string[]; makers: string[]; pieces: number; href: string };

/** Every state with visible products, with the weaves made there. Each links to the heritage search for that state. */
export async function getRegions(): Promise<RegionSummary[]> {
  const [crafts, terms] = await Promise.all([loadCrafts(), getDb().taxonomyTerm.findMany({ where: { kind: "STATE", visible: true }, select: { name: true, description: true, position: true } })]);
  const termByName = new Map(terms.map((t) => [t.name, t]));
  const states = unique(crafts.flatMap((c) => c.summary.states));
  return states
    .map((name) => {
      const rows = crafts.flatMap((c) => c.rows.filter((r) => r.state === name));
      return {
        name,
        description: termByName.get(name)?.description ?? null,
        weaves: unique(rows.map((r) => r.weave)),
        makers: unique(rows.map((r) => r.weaver?.name)),
        pieces: rows.length,
        href: `/weaves?state=${encodeURIComponent(name)}`,
      };
    });
}

// ───────────── Lookbook ─────────────

export const lookHref = (slug: string) => `/lookbook/${encodeURIComponent(slug)}`;

export type LookPieceView = {
  code: string;
  name: string;
  href: string;
  optional: boolean;
  fabric: string | null;
  colour: string | null;
  cover: Picture | null;
  detail: Picture | null;
  /** Sizes with their prices. A piece with no sizes has one entry with an empty size. */
  variants: { sku: string; size: string; pricePaise: number }[];
};

export type LookPage = {
  slug: string;
  occasion: string;
  title: string;
  styling: string;
  index: number;
  total: number;
  tabs: { slug: string; occasion: string; href: string }[];
  previous: { href: string; occasion: string };
  next: { href: string; occasion: string };
  story: { title: string; href: string } | null;
  pieces: LookPieceView[];
};

export const toChoices = (pieces: LookPieceView[]): PieceChoice[] => pieces.map((p) => ({ code: p.code, optional: p.optional, variants: p.variants }));

async function liveLooks() {
  const now = new Date();
  const rows = await getDb().look.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ position: "asc" }, { title: "asc" }],
    include: {
      story: { select: { slug: true, title: true, status: true, startsAt: true, endsAt: true } },
      pieces: {
        orderBy: { position: "asc" },
        select: {
          optional: true,
          product: {
            select: {
              id: true, code: true, name: true, slug: true, status: true, memberOnly: true, fabric: true,
              variants: { where: { active: true }, orderBy: [{ createdAt: "asc" }], select: { sku: true, size: true, colour: true, pricePaise: true } },
            },
          },
        },
      },
    },
  });
  const hidden = await hiddenContent();
  return rows.filter((r) => isLive(r, now) && !hidden.has(`lookbook:${r.id}`));
}

export const getLookTabs = cache(async () => (await liveLooks()).map((l) => ({ slug: l.slug, occasion: l.occasion, href: lookHref(l.slug) })));

/** A look by address; the first look when no address is given. Null when none is published. */
export const getLook = cache(async (slug: string | null): Promise<LookPage | null> => {
  const looks = await liveLooks();
  const index = slug === null ? 0 : looks.findIndex((l) => l.slug === slug);
  const look = looks[index];
  if (!look) return null;
  const visible = look.pieces.filter((p) => p.product.status === "PUBLISHED" && !p.product.memberOnly && p.product.variants.length > 0);
  const photos = await loadPhotos(visible.map((p) => p.product.id));
  const tabs = looks.map((l) => ({ slug: l.slug, occasion: l.occasion, href: lookHref(l.slug) }));
  const around = (i: number) => tabs[(i + tabs.length) % tabs.length];
  const story = look.story && isLive(look.story, new Date()) ? { title: look.story.title, href: storyHref(look.story.slug) } : null;
  return {
    slug: look.slug,
    occasion: look.occasion,
    title: look.title,
    styling: look.styling,
    index,
    total: looks.length,
    tabs,
    previous: { href: around(index - 1).href, occasion: around(index - 1).occasion },
    next: { href: around(index + 1).href, occasion: around(index + 1).occasion },
    story,
    pieces: visible.map((p) => ({
      code: p.product.code,
      name: p.product.name,
      href: `/products/${encodeURIComponent(p.product.slug)}`,
      optional: p.optional,
      fabric: p.product.fabric,
      colour: p.product.variants[0]?.colour ?? null,
      cover: photos.get(p.product.id)?.cover ?? null,
      detail: photos.get(p.product.id)?.detail ?? null,
      variants: p.product.variants.some((v) => v.size !== "")
        ? p.product.variants.filter((v) => v.size !== "").map((v) => ({ sku: v.sku, size: v.size, pricePaise: Number(v.pricePaise) }))
        : [{ sku: p.product.variants[0].sku, size: "", pricePaise: Number(p.product.variants[0].pricePaise) }],
    })),
  };
});

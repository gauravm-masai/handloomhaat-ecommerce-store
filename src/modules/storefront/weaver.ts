import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { toPicture } from "./picture";
import { getCatalogue, type Picture, type ProductCard } from "./catalogue";
import { getRelatedMakers, type DirectoryEntry } from "./directory";

/** A picture in the viewer. Artist work and catalogue views are kept apart by `kind`. */
export type Slide = Picture & { title: string; kind: "portfolio" | "catalogue"; productName?: string };

/** What the public profile shows. No login, earnings or job records are ever read here (PRD-04 J02). */
export type WeaverProfile = {
  id: string;
  name: string;
  slug: string;
  location: string;
  state: string;
  specialities: string[];
  story: string;
  /** The first portfolio picture. Never another person's photograph; null when there is none. */
  hero: Picture | null;
  /** Published, public products linked to this weaver, newest first. */
  products: ProductCard[];
  /** The artist's own pictures, in their order. */
  portfolio: Slide[];
  /** One extra view of each published piece, labelled as a catalogue view. */
  catalogueViews: Slide[];
  /** The facts of one displayed product; null when none of them has a technique or process. */
  craft: { productName: string; productHref: string; weave: string | null; technique: string | null; process: string | null; materials: string | null } | null;
  /** When the maker has no pieces on sale: up to four pieces to look at instead, matching their craft first. */
  alternatives: ProductCard[];
  others: DirectoryEntry[];
  shopHref: string;
};

/** A weaver by address, or null when there is none. The products are the ones a shopper may see. */
export const getWeaver = cache(async (slug: string): Promise<WeaverProfile | null> => {
  const db = getDb();
  const weaver = await db.weaver.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      location: true,
      state: true,
      specialities: true,
      story: true,
      portfolioItems: { orderBy: { position: "asc" }, select: { baseKey: true, kinds: true, altText: true, caption: true } },
    },
  });
  if (!weaver) return null;

  const [catalogue, others] = await Promise.all([getCatalogue(), getRelatedMakers(weaver.id, weaver.state)]);
  const products = catalogue.filter((e) => e.weaverId === weaver.id).map((e) => e.card);

  // Craft notes are scoped to one displayed product: the newest that has something to say.
  const facts = products.length
    ? await db.product.findMany({
        where: { ...publicProducts, weaverId: weaver.id, id: { in: products.map((p) => p.id) } },
        select: { id: true, technique: true, process: true, materials: true },
      })
    : [];
  // With nothing of their own on sale, offer pieces in the maker's own crafts, then the newest pieces.
  const crafts = weaver.specialities.map((x) => x.toLowerCase());
  const alike = (e: (typeof catalogue)[number]) => [e.card.weave, e.fabric].some((v) => v && crafts.some((c) => c.includes(v.toLowerCase()) || v.toLowerCase().includes(c)));
  const alternatives = products.length
    ? []
    : [...catalogue.filter(alike), ...catalogue.filter((e) => !alike(e))].slice(0, 4).map((e) => e.card);

  const noted = products.map((p) => ({ p, f: facts.find((f) => f.id === p.id) })).find(({ f }) => f && (f.technique || f.process));

  const portfolio: Slide[] = weaver.portfolioItems.flatMap((i) => {
    const pic = toPicture(i, "gallery");
    return pic ? [{ ...pic, title: i.caption ?? i.altText, kind: "portfolio" as const }] : [];
  });
  const first = portfolio[0];

  return {
    id: weaver.id,
    name: weaver.name,
    slug: weaver.slug,
    location: weaver.location,
    state: weaver.state,
    specialities: weaver.specialities,
    story: weaver.story,
    hero: first ? { url: first.url, alt: first.alt, srcSet: first.srcSet } : null,
    products,
    portfolio,
    catalogueViews: products.flatMap((p) =>
      p.hoverImage ? [{ url: p.hoverImage.url, alt: p.hoverImage.alt, title: p.name, kind: "catalogue" as const, productName: p.name }] : [],
    ),
    craft: noted?.f
      ? { productName: noted.p.name, productHref: noted.p.href, weave: noted.p.weave, technique: noted.f.technique, process: noted.f.process, materials: noted.f.materials }
      : null,
    alternatives,
    others,
    // The listing already filters by maker, so "all their work" is that view.
    shopHref: `/products?artisan=${encodeURIComponent(weaver.slug)}`,
  };
});

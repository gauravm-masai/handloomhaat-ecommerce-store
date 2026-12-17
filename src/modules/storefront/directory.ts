import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { weaverHref } from "@/modules/content/links";
import { toPicture } from "./picture";
import { getCatalogue, type Picture } from "./catalogue";
import { getMakerStory } from "./home";
import { matchesDirectory, sortMakers, type DirectoryMaker, type DirectoryQuery } from "./directory-query";

export type DirectoryEntry = DirectoryMaker & { slug: string; href: string; image: Picture | null };

export type Directory = {
  /** Over the whole directory, whatever the filters are. */
  totals: { makers: number; states: number; pieces: number };
  /** States where makers live but no piece is on sale yet. Shown so "states" here and on Regions can be reconciled. */
  quietStates: string[];
  /** States with at least one piece on sale (the Regions page counts these). */
  shopStates: number;
  states: string[];
  weaves: string[];
  /** The makers that match the filters, in the chosen order. */
  makers: DirectoryEntry[];
  /** The homepage's "Behind the loom" maker, when that placement is valid. */
  feature: { name: string; location: string; weave: string | null; href: string; image: Picture } | null;
};

/**
 * Every public maker once per request. Products come from the shared catalogue
 * read, so only published, non-member-only products are counted. A maker with
 * no pieces stays listed. Only public profile fields are selected.
 */
export const getDirectoryEntries = cache(async (): Promise<DirectoryEntry[]> => {
  const [weavers, catalogue] = await Promise.all([
    getDb().weaver.findMany({
      select: {
        id: true,
        slug: true,
        name: true,
        location: true,
        state: true,
        specialities: true,
        portfolioItems: { orderBy: { position: "asc" }, take: 1, select: { baseKey: true, kinds: true, altText: true } },
      },
    }),
    getCatalogue(),
  ]);

  const pieces = new Map<string, { count: number; weaves: Set<string> }>();
  for (const e of catalogue) {
    if (!e.weaverId) continue;
    const mine = pieces.get(e.weaverId) ?? { count: 0, weaves: new Set<string>() };
    mine.count += 1;
    if (e.card.weave) mine.weaves.add(e.card.weave);
    pieces.set(e.weaverId, mine);
  }

  return weavers.map((w) => {
    const mine = pieces.get(w.id);
    const study = w.portfolioItems[0];
    return {
      id: w.id,
      slug: w.slug,
      href: weaverHref(w.slug),
      name: w.name,
      location: w.location,
      state: w.state,
      specialities: w.specialities,
      weaves: [...(mine?.weaves ?? [])].sort(),
      count: mine?.count ?? 0,
      image: toPicture(study, "homeCard"),
    };
  });
});

const distinct = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));

export async function getDirectory(query: DirectoryQuery): Promise<Directory> {
  const [all, story] = await Promise.all([getDirectoryEntries(), getMakerStory()]);
  const match = story ? all.find((m) => m.href === story.href) : undefined;
  const withPieces = new Set(all.filter((m) => m.count > 0).map((m) => m.state));
  return {
    quietStates: distinct(all.map((m) => m.state).filter((st) => !withPieces.has(st))),
    shopStates: withPieces.size,
    totals: { makers: all.length, states: new Set(all.map((m) => m.state)).size, pieces: all.reduce((n, m) => n + m.count, 0) },
    states: distinct(all.map((m) => m.state)),
    weaves: distinct(all.flatMap((m) => m.weaves)),
    makers: sortMakers(all.filter((m) => matchesDirectory(m, query)), query.sort),
    // The feature needs a picture; without one the introduction is text only.
    feature: story?.image ? { name: story.name, location: story.location, weave: match?.weaves[0] ?? null, href: story.href, image: story.image } : null,
  };
}

/** Other makers for "Meet more weavers": the same state first, then the directory's stable name order. */
export async function getRelatedMakers(weaverId: string, state: string, count = 4): Promise<DirectoryEntry[]> {
  const all = await getDirectoryEntries();
  return sortMakers(all.filter((m) => m.id !== weaverId), "name")
    .map((m, i) => ({ m, i }))
    .sort((a, b) => Number(b.m.state === state) - Number(a.m.state === state) || a.i - b.i)
    .slice(0, count)
    .map(({ m }) => m);
}

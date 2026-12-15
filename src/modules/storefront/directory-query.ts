// The weaver directory's rules, with no database and no React, so they can be
// tested on their own. Filters live in the address, so a view can be shared and
// restored by the Back button (Our Weavers build guide, section 4 and 6).
//
// Rules: every word of the search must match (any case); state and weave are
// exact choices; the filters combine with AND. A final tie is broken by the
// maker's id so the order never changes between visits.

export const DIRECTORY_SORTS = ["name", "name-desc", "state", "pieces"] as const;
export type DirectorySort = (typeof DIRECTORY_SORTS)[number];
export const DIRECTORY_VIEWS = ["grid", "list"] as const;
export type DirectoryView = (typeof DIRECTORY_VIEWS)[number];

export type DirectoryQuery = { q: string; state: string | null; weave: string | null; sort: DirectorySort; view: DirectoryView };

/** What the filters and sorting need to know about one maker. */
export type DirectoryMaker = {
  id: string;
  name: string;
  location: string;
  state: string;
  specialities: string[];
  /** Weaves of the maker's eligible products. A generic technique is never a weave. */
  weaves: string[];
  /** Eligible products, each counted once however many sizes or colours it has. */
  count: number;
};

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const MAX_TEXT = 100;

/** Reads the address. Anything unknown or too long falls back to the default. */
export function parseDirectoryQuery(raw: Raw): DirectoryQuery {
  const text = (key: string) => (first(raw[key]) ?? "").trim().slice(0, MAX_TEXT);
  const sort = first(raw.sort);
  const view = first(raw.view);
  return {
    q: text("q"),
    state: text("state") || null,
    weave: text("weave") || null,
    sort: DIRECTORY_SORTS.find((s) => s === sort) ?? "name",
    view: DIRECTORY_VIEWS.find((v) => v === view) ?? "grid",
  };
}

export function hasDirectoryFilters(query: DirectoryQuery): boolean {
  return query.q !== "" || query.state !== null || query.weave !== null;
}

export function matchesDirectory(maker: DirectoryMaker, query: DirectoryQuery): boolean {
  if (query.state && maker.state !== query.state) return false;
  if (query.weave && !maker.weaves.includes(query.weave)) return false;
  const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [maker.name, maker.location, maker.state, ...maker.specialities, ...maker.weaves].join(" ").toLowerCase();
  return words.every((w) => haystack.includes(w));
}

const byText = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" });

export function sortMakers<T extends DirectoryMaker>(makers: T[], sort: DirectorySort): T[] {
  const order: Record<DirectorySort, (a: T, b: T) => number> = {
    name: (a, b) => byText(a.name, b.name),
    "name-desc": (a, b) => byText(b.name, a.name),
    state: (a, b) => byText(a.state, b.state) || byText(a.name, b.name),
    pieces: (a, b) => b.count - a.count || byText(a.name, b.name),
  };
  return [...makers].sort((a, b) => order[sort](a, b) || a.id.localeCompare(b.id));
}

/** The address for a query, leaving out every default so the plain directory stays at /weavers. */
export function directoryHref(path: string, query: Partial<DirectoryQuery>): string {
  const p = new URLSearchParams();
  if (query.q) p.set("q", query.q);
  if (query.state) p.set("state", query.state);
  if (query.weave) p.set("weave", query.weave);
  if (query.sort && query.sort !== "name") p.set("sort", query.sort);
  if (query.view && query.view !== "grid") p.set("view", query.view);
  const text = p.toString();
  return text ? `${path}?${text}` : path;
}

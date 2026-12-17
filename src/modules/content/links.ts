// Where a link goes. Pages store what they point at (a product, a maker, a
// weave); these functions turn that into an address, so a renamed page is
// fixed once here. The listing takes its filters as query parameters
// (LLD section 4, Discovery).

export type TermKind = "WEAVE" | "FABRIC" | "COLOUR" | "STATE" | "REGION" | "OCCASION";

const FILTER_PARAM: Record<TermKind, string> = {
  WEAVE: "weave",
  FABRIC: "fabric",
  COLOUR: "colour",
  STATE: "state",
  REGION: "region",
  OCCASION: "occasion",
};

export const LISTING_PATH = "/products";

/** A menu section's share of the catalogue: one category, or everything except one. */
export type Scope = { category?: string; not?: string };

export function termHref(kind: TermKind, name: string, scope: Scope = {}): string {
  const extra = (scope.category ? `&category=${encodeURIComponent(scope.category)}` : "") + (scope.not ? `&not=${encodeURIComponent(scope.not)}` : "");
  return `${LISTING_PATH}?${FILTER_PARAM[kind]}=${encodeURIComponent(name)}${extra}`;
}

export function categoryHref(slug: string): string {
  return `${LISTING_PATH}?category=${encodeURIComponent(slug)}`;
}

export function collectionHref(slug: string): string {
  return `${LISTING_PATH}?collection=${encodeURIComponent(slug)}`;
}

export function productHref(slug: string): string {
  return `/products/${encodeURIComponent(slug)}`;
}

export function weaverHref(slug: string): string {
  return `/weavers/${encodeURIComponent(slug)}`;
}

const TERM_KINDS = new Set<string>(Object.keys(FILTER_PARAM));

/** A stored term reference looks like "WEAVE:Kanjeevaram". Anything else is rejected. */
export function parseTermRef(ref: string): { kind: TermKind; name: string } | null {
  const at = ref.indexOf(":");
  if (at < 1) return null;
  const kind = ref.slice(0, at);
  const name = ref.slice(at + 1);
  return TERM_KINDS.has(kind) && name ? { kind: kind as TermKind, name } : null;
}

export function termRef(kind: TermKind, name: string): string {
  return `${kind}:${name}`;
}

/** A page of this site (starting with one slash) or an in-page anchor. Never another site. */
export function isSitePath(path: string): boolean {
  return (/^\/(?!\/)/.test(path) || /^#[\w-]+$/.test(path)) && !/[\s\\]/.test(path);
}

export type LinkTarget = { kind: "PRODUCT" | "WEAVER" | "TERM" | "PATH"; ref: string | null };

/** The address for a stored link, or null when what it points at is missing or not allowed. */
export function resolveLink(
  target: LinkTarget,
  context: { productSlug?: string | null; weaverSlug?: string | null },
): string | null {
  switch (target.kind) {
    case "PRODUCT":
      return context.productSlug ? productHref(context.productSlug) : null;
    case "WEAVER":
      return context.weaverSlug ? weaverHref(context.weaverSlug) : null;
    case "TERM": {
      const term = target.ref ? parseTermRef(target.ref) : null;
      return term ? termHref(term.kind, term.name) : null;
    }
    case "PATH":
      return target.ref && isSitePath(target.ref) ? target.ref : null;
  }
}

const TERM_PAGE: Partial<Record<TermKind, string>> = { WEAVE: "weaves", FABRIC: "fabrics", STATE: "regions", OCCASION: "occasions" };

/** The page that tells a term's story, such as "Discover the craft" for a weave. */
export function termPageHref(kind: TermKind, slug: string): string {
  return `/${TERM_PAGE[kind] ?? "terms"}/${encodeURIComponent(slug)}`;
}

import "server-only";
import { cache } from "react";
import { isBuilt } from "@/config/navigation";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { getViewer } from "@/modules/marketing/visibility";
import { mediaUrl } from "./media";
import { categoryHref, collectionHref, termHref, type Scope, type TermKind } from "./links";
import type { NavSource } from "@/generated/prisma/enums";

/** `count` is the number of products behind a link, shown only where a page asks for it. */
export type NavLinkView = { label: string; href: string; count?: number };
/** A menu column: a heading with links, filled from live data when it has a source. `headingHref` makes the heading itself a link. */
export type NavColumn = { heading: string; links: NavLinkView[]; headingHref?: string; headingCount?: number };
export type NavEntry = {
  label: string;
  href: string | null;
  columns: NavColumn[];
  picture: { url: string; alt: string } | null;
};
export type FooterGroup = { heading: string; links: NavLinkView[] };

const TERM_SOURCES: Partial<Record<NavSource, TermKind>> = {
  WEAVE: "WEAVE",
  FABRIC: "FABRIC",
  OCCASION: "OCCASION",
  STATE: "STATE",
  REGION: "REGION",
  COLOUR: "COLOUR",
};

// A menu section lists only what its own products come in. "Sarees" shows the
// weaves of sarees; "Ethnic Wear" shows everything except sarees.
const SECTION_SCOPE: Record<string, Scope> = { "/sarees": { category: "sarees" }, "/ethnic-wear": { not: "sarees" } };

/** The products of a scope: published, and in (or outside) a top category and its subcategories. */
function scoped(scope: Scope) {
  const inside = (slug: string) => ({ is: { OR: [{ slug }, { parent: { slug } }] } });
  return {
    ...publicProducts,
    ...(scope.category ? { category: inside(scope.category) } : {}),
    ...(scope.not ? { NOT: { category: inside(scope.not) } } : {}),
  };
}

/** Names of a kind that have published products (within a scope, if given), in the order Marketing set (then by name). */
export async function termsInUse(kind: TermKind, scope: Scope = {}) {
  const db = getDb();
  const used = new Set<string>();
  if (kind === "COLOUR") {
    const rows = await db.variant.findMany({
      where: { active: true, product: scoped(scope) },
      distinct: ["colour"],
      select: { colour: true },
    });
    for (const row of rows) if (row.colour) used.add(row.colour);
  } else {
    const rows = await db.product.findMany({
      where: scoped(scope),
      select: { weave: true, fabric: true, state: true, region: true, occasion: true },
    });
    const field = kind.toLowerCase() as "weave" | "fabric" | "state" | "region" | "occasion";
    for (const row of rows) if (row[field]) used.add(row[field]);
  }
  const terms = await db.taxonomyTerm.findMany({
    where: { kind, visible: true },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
  return terms.filter((t) => used.has(t.name));
}

async function columnLinks(source: NavSource, scope: Scope): Promise<NavLinkView[]> {
  const db = getDb();
  const kind = TERM_SOURCES[source];
  if (kind) return (await termsInUse(kind, scope)).map((t) => ({ label: t.name, href: termHref(kind, t.name, scope) }));
  if (source === "COLLECTION") {
    const rows = await db.collection.findMany({ where: { products: { some: { product: publicProducts } }, ...((await getViewer()).tier ? {} : { memberOnly: false }) }, orderBy: [{ position: "asc" }, { name: "asc" }] });
    return rows.map((c) => ({ label: c.name, href: collectionHref(c.slug) }));
  }
  const rows = await db.category.findMany({
    where: { parentId: null, ...(scope.not ? { slug: { not: scope.not } } : {}), ...(scope.category ? { slug: scope.category } : {}) },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
  return rows.map((c) => ({ label: c.name, href: categoryHref(c.slug) }));
}

export const getHeaderNav = cache(async (): Promise<NavEntry[]> => {
  const items = await getDb().navItem.findMany({
    where: { menu: "HEADER", visible: true },
    include: { media: true },
    orderBy: [{ position: "asc" }, { label: "asc" }],
  });
  const tops = items.filter((i) => !i.parentId);
  return Promise.all(
    tops.map(async (top) => {
      const scope = (top.href && SECTION_SCOPE[top.href]) || {};
      const columns = await Promise.all(
        items
          .filter((c) => c.parentId === top.id)
          .map(async (c) => ({
            heading: c.label,
            links: c.source ? await columnLinks(c.source, scope) : c.href && isBuilt(c.href) ? [{ label: c.label, href: c.href }] : [],
          })),
      );
      return {
        label: top.label,
        href: top.href,
        columns: columns.filter((c) => c.links.length > 0),
        picture: top.media ? { url: mediaUrl(top.media.objectKey), alt: top.media.altText } : null,
      };
    }),
  );
});

export const getFooterNav = cache(async (): Promise<FooterGroup[]> => {
  const items = await getDb().navItem.findMany({
    where: { menu: "FOOTER", visible: true },
    orderBy: [{ position: "asc" }, { label: "asc" }],
  });
  return items
    .filter((i) => !i.parentId)
    .map((group) => ({
      heading: group.label,
      links: items
        .filter((c) => c.parentId === group.id && c.href && isBuilt(c.href))
        .map((c) => ({ label: c.label, href: c.href as string })),
    }))
    .filter((g) => g.links.length > 0);
});

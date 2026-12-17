import "server-only";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { getViewer } from "@/modules/marketing/visibility";
import { categoryHref, collectionHref, termHref } from "./links";
import { termsInUse, type NavColumn } from "./nav";

// The link lists behind the menu's section pages. Only what has a published
// product is listed, so no link opens an empty page.

/** Each top category with its subcategories. `without` leaves a section out, as "Ethnic wear" does with sarees. */
export async function categoryGroups(without: string[] = []): Promise<NavColumn[]> {
  const rows = await getDb().category.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: { id: true, parentId: true, slug: true, name: true, _count: { select: { products: { where: publicProducts } } } },
  });
  const own = (id: string) => rows.find((r) => r.id === id)?._count.products ?? 0;
  return rows
    .filter((top) => !top.parentId && !without.includes(top.slug))
    .map((top) => {
      const kids = rows.filter((c) => c.parentId === top.id && own(c.id) > 0);
      const total = own(top.id) + kids.reduce((sum, c) => sum + own(c.id), 0);
      const children = kids.filter((c) => c.name.toLowerCase() !== top.name.toLowerCase());
      // A category with no subcategories is one clickable heading: it never repeats its own name as a tile (Blouses > Blouses).
      return {
        heading: top.name,
        headingHref: categoryHref(top.slug),
        headingCount: total,
        links: children.map((c) => ({ label: c.name, href: categoryHref(c.slug), count: own(c.id) })),
      };
    })
    .filter((group) => (group.headingCount ?? 0) > 0);
}

export async function collectionLinks(): Promise<NavColumn[]> {
  const member = Boolean((await getViewer()).tier);
  const rows = await getDb().collection.findMany({
    where: { products: { some: { product: publicProducts } }, ...(member ? {} : { memberOnly: false }) },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
  return rows.length ? [{ heading: "", links: rows.map((c) => ({ label: c.name, href: collectionHref(c.slug) })) }] : [];
}

export async function fabricLinks(): Promise<NavColumn[]> {
  const terms = await termsInUse("FABRIC");
  return terms.length ? [{ heading: "", links: terms.map((t) => ({ label: t.name, href: termHref("FABRIC", t.name) })) }] : [];
}

import "server-only";
import { getDb } from "@/lib/db";
import { collectionHref } from "@/modules/content/links";
import { contentInput } from "@/modules/marketing/content-rules";
import { FEATURED_SLOT } from "@/modules/marketing/content";
import { campaignOfContent, getViewer, hiddenContent } from "@/modules/marketing/visibility";
import { getCatalogue, type Picture } from "./catalogue";

export type FeaturedCollection = { id: string; title: string; body: string; href: string; image: Picture | null; campaignId: string | null };

/** The collections Marketing has featured, in its order, that this visitor may see and that have something on sale. */
export async function getFeaturedCollections(): Promise<FeaturedCollection[]> {
  const db = getDb();
  const [rows, viewer, hidden, campaigns] = await Promise.all([
    db.placement.findMany({ where: { slot: FEATURED_SLOT, targetType: "collection", active: true }, orderBy: [{ position: "asc" }, { id: "asc" }], include: { contentPage: true } }),
    getViewer(),
    hiddenContent(),
    campaignOfContent(),
  ]);
  if (rows.length === 0) return [];
  const [collections, catalogue] = await Promise.all([
    db.collection.findMany({
      where: { id: { in: rows.map((r) => r.targetRef) }, ...(viewer.tier ? {} : { memberOnly: false }) },
      select: { id: true, slug: true, products: { orderBy: { position: "asc" }, select: { productId: true } } },
    }),
    getCatalogue(),
  ]);
  const cards = new Map(catalogue.map((e) => [e.card.id, e.card]));
  return rows.flatMap((row) => {
    const collection = collections.find((c) => c.id === row.targetRef);
    const parsed = contentInput.safeParse(row.contentPage?.published);
    const content = parsed.success && parsed.data.kind === "collection" ? parsed.data : null;
    const lead = collection?.products.map((p) => cards.get(p.productId)).find(Boolean);
    if (!collection || !content || !lead || hidden.has(`collection:${row.targetRef}`)) return [];
    return [{ id: collection.id, title: content.title, body: content.body, href: collectionHref(collection.slug), image: lead.image, campaignId: campaigns.get(`collection:${row.targetRef}`) ?? null }];
  });
}

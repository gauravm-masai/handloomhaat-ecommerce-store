// After the new catalogue is loaded, reconnects what pointed at the old
// products and weavers, using stable business identifiers (product code,
// weaver code, collection slug). Anything that cannot be reconnected is
// reported, never guessed.

import type { PrismaClient } from "@/generated/prisma/client";
import type { Snapshot } from "./run";

export type RelinkReport = {
  heroSlides: { linked: number; unresolved: string[] };
  staff: { linked: number; unresolved: string[] };
  offers: { linked: number; unresolved: string[] };
  /** Rules put back after the links were restored; any that failed are listed. */
  checks: { restored: string[]; failed: string[] };
};

export async function relink(db: PrismaClient, snapshot: Pick<Snapshot, "checks" | "heroSlides" | "staffWeaverLinks" | "offerProducts" | "offerCollections">): Promise<RelinkReport> {
  const products = new Map((await db.product.findMany({ select: { id: true, code: true } })).map((p) => [p.code, p.id]));
  const weavers = new Map((await db.weaver.findMany({ select: { id: true, code: true } })).map((w) => [w.code, w.id]));
  const collections = new Map((await db.collection.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));

  const report: RelinkReport = {
    heroSlides: { linked: 0, unresolved: [] },
    staff: { linked: 0, unresolved: [] },
    offers: { linked: 0, unresolved: [] },
    checks: { restored: [], failed: [] },
  };

  for (const slide of snapshot.heroSlides) {
    const productId = slide.productCode ? products.get(slide.productCode) : undefined;
    const weaverId = slide.weaverCode ? weavers.get(slide.weaverCode) : undefined;
    if (slide.productCode && !productId) report.heroSlides.unresolved.push(`${slide.code}: product ${slide.productCode} is not in the new catalogue`);
    if (slide.weaverCode && !weaverId) report.heroSlides.unresolved.push(`${slide.code}: weaver ${slide.weaverCode} is not in the new catalogue`);
    if (!productId && !weaverId) continue;
    await db.heroSlide.update({
      where: { code: slide.code },
      data: { ...(productId ? { productId } : {}), ...(weaverId ? { weaverId } : {}) },
    });
    report.heroSlides.linked += 1;
  }

  for (const link of snapshot.staffWeaverLinks) {
    const weaverId = weavers.get(link.weaverCode);
    if (!weaverId) {
      report.staff.unresolved.push(`staff login ${link.staffUserId}: weaver ${link.weaverCode} is not in the new catalogue`);
      continue;
    }
    await db.staffUser.update({ where: { id: link.staffUserId }, data: { weaverId } });
    report.staff.linked += 1;
  }

  for (const link of snapshot.offerProducts) {
    const productId = products.get(link.productCode);
    if (!productId) {
      report.offers.unresolved.push(`offer ${link.offerId}: product ${link.productCode}`);
      continue;
    }
    await db.offerProduct.upsert({
      where: { offerId_productId: { offerId: link.offerId, productId } },
      create: { offerId: link.offerId, productId },
      update: {},
    });
    report.offers.linked += 1;
  }
  for (const link of snapshot.offerCollections) {
    const collectionId = collections.get(link.collectionSlug);
    if (!collectionId) {
      report.offers.unresolved.push(`offer ${link.offerId}: collection ${link.collectionSlug}`);
      continue;
    }
    await db.offerCollection.upsert({
      where: { offerId_collectionId: { offerId: link.offerId, collectionId } },
      create: { offerId: link.offerId, collectionId },
      update: {},
    });
    report.offers.linked += 1;
  }
  for (const c of snapshot.checks ?? []) {
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "${c.table}" ADD CONSTRAINT "${c.name}" ${c.def}`);
      report.checks.restored.push(`${c.table}.${c.name}`);
    } catch {
      report.checks.failed.push(`${c.table}.${c.name} (some rows still break the rule)`);
    }
  }
  return report;
}

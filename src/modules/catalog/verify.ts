// Compares the database and storage with the catalogue files after an import.
// Every check reports pass or fail with what it found, so a failure is clear.

import type { PrismaClient } from "@/generated/prisma/client";
import { VARIATION_NAMES } from "@/modules/media/image-config";
import { kindOf } from "@/modules/media/image-delivery";
import type { MediaStorage } from "@/modules/media/storage";
import { listCatalogueObjects } from "./cleanup";
import type { Validated } from "./import/validate";

export type Check = { name: string; ok: boolean; detail: string };

const check = (name: string, ok: boolean, detail: string): Check => ({ name, ok, detail });

export async function verifyCatalogue(db: PrismaClient, storage: MediaStorage | null, expected: Validated): Promise<Check[]> {
  const out: Check[] = [];
  const plan = expected.plan;
  const want = {
    products: plan.products.length,
    variants: plan.products.reduce((n, p) => n + p.variants.length, 0),
    weavers: plan.weavers.length,
    portfolio: expected.assets.stats.portfolioImages,
    images: expected.assets.stats.productImages,
    variations: expected.assets.stats.variations,
    tryOn: expected.assets.stats.tryOnVariations,
  };

  const [products, variants, weavers, portfolio, images, variations, tryOn] = await Promise.all([
    db.product.count({ where: { code: { in: plan.products.map((p) => p.code) } } }),
    db.variant.count({ where: { sku: { in: plan.products.flatMap((p) => p.variants.map((v) => v.sku)) } } }),
    db.weaver.count({ where: { code: { in: plan.weavers.map((w) => w.code) } } }),
    db.portfolioItem.count(),
    db.productImage.count(),
    db.imageVariation.count({ where: { productImageId: { not: null } } }),
    db.imageVariation.count({ where: { kind: "TRY_ON" } }),
  ]);
  const same = (name: string, found: number, wanted: number) =>
    out.push(check(name, found === wanted, `${found} in the database, ${wanted} in the files`));
  same("Products", products, want.products);
  same("SKUs", variants, want.variants);
  same("Weavers", weavers, want.weavers);
  same("Weaver portfolio photos", portfolio, want.portfolio);
  same("Product pictures", images, want.images);
  same("Product image sizes", variations, want.variations);
  same("Try-on files", tryOn, want.tryOn);

  const totalProducts = await db.product.count();
  out.push(check("No other products", totalProducts === want.products, `${totalProducts} products in total`));

  // Products carry the right prices.
  const priced = await db.variant.findMany({ select: { sku: true, pricePaise: true } });
  const wantPrice = new Map(plan.products.flatMap((p) => p.variants.map((v) => [v.sku, v.pricePaise] as const)));
  const wrong = priced.filter((v) => wantPrice.get(v.sku) !== v.pricePaise).map((v) => v.sku);
  out.push(check("Prices match the files", wrong.length === 0, wrong.length ? `differ: ${wrong.slice(0, 5).join(", ")}` : "every price matches"));

  // Every product has a cover picture and consecutive positions.
  const rows = await db.product.findMany({
    select: { code: true, status: true, images: { select: { position: true, kinds: true, isTryOn: true }, orderBy: { position: "asc" } }, tryOnAllowed: true },
  });
  const noImages = rows.filter((p) => p.images.length === 0).map((p) => p.code);
  out.push(check("Every product has pictures", noImages.length === 0, noImages.length ? `none: ${noImages.slice(0, 5).join(", ")}` : "all have pictures"));
  const gaps = rows.filter((p) => p.images.some((img, i) => img.position !== i)).map((p) => p.code);
  out.push(check("Picture order is 0, 1, 2…", gaps.length === 0, gaps.length ? `gaps: ${gaps.slice(0, 5).join(", ")}` : "in order"));
  const noTryOn = rows.filter((p) => p.tryOnAllowed && !p.images.some((i) => i.isTryOn && i.kinds.includes("TRY_ON"))).map((p) => p.code);
  out.push(check("Try-on products have a try-on file", noTryOn.length === 0, noTryOn.length ? `missing: ${noTryOn.join(", ")}` : "all do"));

  // Each picture lists exactly the sizes it has.
  const withRows = await db.productImage.findMany({ select: { identifier: true, kinds: true, variations: { select: { kind: true } } } });
  const mismatch = withRows.filter((i) => [...i.kinds].sort().join() !== i.variations.map((v) => v.kind).sort().join()).map((i) => i.identifier);
  out.push(check("Listed sizes match stored sizes", mismatch.length === 0, mismatch.length ? `differ: ${mismatch.slice(0, 5).join(", ")}` : "match"));
  const incomplete = withRows.filter((i) => VARIATION_NAMES.filter((n) => n !== "try-on").some((n) => !i.kinds.includes(kindOf(n) as never))).map((i) => i.identifier);
  out.push(check("Every product picture has all seven sizes", incomplete.length === 0, incomplete.length ? `incomplete: ${incomplete.slice(0, 5).join(", ")}` : "complete"));

  // Nothing points at nothing.
  const [orphanVariations] = await db.$queryRawUnsafe<{ n: bigint }[]>(
    `SELECT count(*) AS n FROM image_variation WHERE product_image_id IS NULL AND portfolio_item_id IS NULL`,
  );
  out.push(check("No orphaned image sizes", Number(orphanVariations?.n ?? 0) === 0, `${orphanVariations?.n ?? 0} orphaned`));
  const unlinked = await db.product.count({ where: { OR: [{ weaverId: null }, { categoryId: null }] } });
  out.push(check("Every product has a weaver and category", unlinked === 0, `${unlinked} without`));

  // Homepage links.
  const slides = await db.heroSlide.findMany({
    select: { code: true, primaryKind: true, secondaryKind: true, productId: true, weaverId: true },
  });
  const broken = slides
    .filter((s) => ([s.primaryKind, s.secondaryKind].includes("PRODUCT") && !s.productId) || ([s.primaryKind, s.secondaryKind].includes("WEAVER") && !s.weaverId))
    .map((s) => s.code);
  out.push(check("Homepage banner links point at products and weavers", broken.length === 0, broken.length ? `broken: ${broken.join(", ")}` : `${slides.length} banners checked`));

  // Storage: every stored size is really there.
  if (storage) {
    const keys = new Set((await listCatalogueObjects(storage, "public")).map((o) => o.key));
    const expectedKeys = (await db.imageVariation.findMany({ select: { objectKey: true } })).map((v) => v.objectKey);
    const missing = expectedKeys.filter((k) => !keys.has(k));
    out.push(check("Every stored size exists in the public bucket", missing.length === 0, missing.length ? `${missing.length} missing, e.g. ${missing[0]}` : `${expectedKeys.length} files found`));
    const masterKeys = new Set((await listCatalogueObjects(storage, "masters")).map((o) => o.key));
    const wantMasters = [
      ...(await db.productImage.findMany({ select: { masterKey: true } })),
      ...(await db.portfolioItem.findMany({ select: { masterKey: true } })),
    ].map((r) => r.masterKey);
    const noMaster = wantMasters.filter((k) => !masterKeys.has(k));
    out.push(check("Every original exists in the private bucket", noMaster.length === 0, noMaster.length ? `${noMaster.length} missing` : `${wantMasters.length} originals found`));
  }
  return out;
}

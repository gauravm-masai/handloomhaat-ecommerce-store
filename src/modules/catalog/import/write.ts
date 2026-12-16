// Writes one weaver or one whole product inside the transaction it is given.
// Everything compares before it writes, so a second run of the same file
// changes nothing and reports "unchanged".

import { Prisma, type ImageVariationKind } from "@/generated/prisma/client";
import { kindOf } from "@/modules/media/image-delivery";
import { variationKey } from "@/modules/media/image-keys";
import type { PreparedImage } from "@/modules/media/image-service";
import type { PortfolioAsset, ProductAsset } from "./assets";
import { UserError } from "./errors";
import type { ProductPlan, WeaverPlan } from "./plan";
import { slugify } from "./slug";
import { ensureTerms } from "../terms";

type Tx = Prisma.TransactionClient;

export type Action = "created" | "updated" | "unchanged";
export type Tally = { created: number; updated: number; unchanged: number };

/** A business rejection found while writing, not a crash. The transaction rolls back. */
export class ConflictError extends UserError {}

/** Same value, whatever the key order or number type the database returned. */
const canon = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) => {
    if (typeof v === "bigint") return v.toString();
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)));
    }
    return v;
  });

/** The values of `like`'s keys, read from `row`. */
const pick = <T extends Record<string, unknown>>(row: Record<string, unknown>, like: T) =>
  Object.fromEntries(Object.keys(like).map((key) => [key, row[key]]));

const jsonOrNull = (value: Prisma.InputJsonValue | null) =>
  value === null ? Prisma.DbNull : value;

async function freeSlug(
  taken: (slug: string) => Promise<boolean>,
  base: string,
  code: string,
): Promise<string> {
  if (!(await taken(base))) return base;
  const withCode = slugify(`${base} ${code}`);
  if (!(await taken(withCode))) return withCode;
  throw new ConflictError(`the page address "${base}" is already used by something else`);
}

// ───────────────────────────── Weaver ────────────────────────────────

export async function writeWeaver(
  tx: Tx,
  plan: WeaverPlan,
  assetOf: (file: string) => PortfolioAsset | undefined,
): Promise<Action> {
  const existing = await tx.weaver.findUnique({
    where: { code: plan.code },
    include: { portfolioItems: true },
  });
  const fields = {
    name: plan.name,
    location: plan.location,
    state: plan.state,
    specialities: plan.specialities,
    story: plan.story,
  };
  let changed = false;

  let weaverId: string;
  if (!existing) {
    const slug = await freeSlug(
      async (candidate) => (await tx.weaver.findUnique({ where: { slug: candidate } })) !== null,
      plan.slug,
      plan.code,
    );
    weaverId = (await tx.weaver.create({ data: { code: plan.code, slug, ...fields } })).id;
    changed = true;
  } else {
    weaverId = existing.id;
    if (canon(fields) !== canon(pick(existing, fields))) {
      await tx.weaver.update({ where: { id: existing.id }, data: { ...fields, version: { increment: 1 } } });
      changed = true;
    }
  }

  // The file owns the portfolio: pictures dropped from it are removed.
  const wanted = plan.portfolio.flatMap((item, position) => {
    const asset = assetOf(item.file);
    if (!asset) throw new ConflictError(`portfolio picture ${item.file} was not prepared`);
    return [{ asset, altText: item.altText, caption: item.caption, position }];
  });
  const current = new Map((existing?.portfolioItems ?? []).map((item) => [item.identifier, item]));
  for (const item of wanted) {
    const prepared = item.asset.prepared;
    const fields = {
      altText: item.altText,
      caption: item.caption,
      position: item.position,
      ...pictureFields(prepared),
      sourceWidth: item.asset.sourceWidth,
      sourceHeight: item.asset.sourceHeight,
    };
    const found = current.get(prepared.identifier);
    let itemId: string;
    if (!found) {
      itemId = (await tx.portfolioItem.create({ data: { weaverId, identifier: prepared.identifier, ...fields } })).id;
      changed = true;
    } else {
      itemId = found.id;
      if (canon(fields) !== canon(pick(found, fields))) {
        await tx.portfolioItem.update({ where: { id: found.id }, data: fields });
        changed = true;
      }
    }
    if (await syncVariations(tx, { portfolioItemId: itemId }, prepared)) changed = true;
  }
  const keep = new Set(wanted.map((item) => item.asset.prepared.identifier));
  const stale = [...current.values()].filter((item) => !keep.has(item.identifier));
  if (stale.length) {
    await tx.portfolioItem.deleteMany({ where: { id: { in: stale.map((item) => item.id) } } });
    changed = true;
  }

  return !existing ? "created" : changed ? "updated" : "unchanged";
}

/** The columns every stored picture carries, whoever owns it. */
export function pictureFields(prepared: PreparedImage) {
  return {
    baseKey: prepared.baseKey,
    masterKey: prepared.masterKey,
    versionHash: prepared.versionHash,
    kinds: prepared.variations.map((v) => kindOf(v.name) as ImageVariationKind),
    sourceChecksum: prepared.master.checksum,
    masterBytes: prepared.master.sizeBytes,
    processingVersion: prepared.processingVersion,
  };
}

/** Makes the stored-file rows of one picture match the prepared picture. Returns true if anything changed. */
export async function syncVariations(
  tx: Tx,
  owner: { productImageId: string } | { portfolioItemId: string },
  prepared: PreparedImage,
): Promise<boolean> {
  const where = owner;
  const existing = new Map((await tx.imageVariation.findMany({ where })).map((row) => [row.kind, row]));
  let changed = false;
  for (const file of prepared.variations) {
    const kind = kindOf(file.name) as ImageVariationKind;
    const fields = {
      objectKey: variationKey(prepared.baseKey, file.name),
      width: file.width,
      height: file.height,
      sizeBytes: file.sizeBytes,
      mimeType: file.mimeType,
      checksum: file.checksum,
      processingVersion: prepared.processingVersion,
    };
    const found = existing.get(kind);
    existing.delete(kind);
    if (!found) {
      await tx.imageVariation.create({ data: { ...owner, kind, ...fields } });
      changed = true;
    } else if (canon(fields) !== canon(pick(found, fields))) {
      await tx.imageVariation.update({ where: { id: found.id }, data: fields });
      changed = true;
    }
  }
  if (existing.size) {
    await tx.imageVariation.deleteMany({ where: { id: { in: [...existing.values()].map((row) => row.id) } } });
    changed = true;
  }
  return changed;
}

// ───────────────────────────── Product ───────────────────────────────

export type ProductResult = { action: Action; variants: Tally };

export type RunContext = {
  now: Date;
  /** Position of each category path and collection name in the file, first seen first. */
  categoryOrder: Map<string, number>;
  collectionOrder: Map<string, number>;
  /** Position of the product in the file, used to order a collection. */
  productOrder: number;
};

async function ensureCategory(tx: Tx, path: string[], context: RunContext): Promise<string> {
  let parentId: string | null = null;
  for (let depth = 1; depth <= path.length; depth += 1) {
    const names = path.slice(0, depth);
    const slug = names.map(slugify).join("-");
    const found = await tx.category.findUnique({ where: { slug } });
    if (found) {
      parentId = found.id;
      continue;
    }
    const created: { id: string } = await tx.category.create({
      data: {
        slug,
        name: names[depth - 1] ?? slug,
        parentId,
        position: context.categoryOrder.get(names.join(" > ")) ?? 0,
      },
    });
    parentId = created.id;
  }
  if (!parentId) throw new ConflictError("the category is empty");
  return parentId;
}

async function ensureCollections(tx: Tx, names: string[], context: RunContext): Promise<string[]> {
  const ids: string[] = [];
  for (const name of names) {
    const slug = slugify(name);
    const found = await tx.collection.findUnique({ where: { slug } });
    ids.push(
      found
        ? found.id
        : (
            await tx.collection.create({
              data: { slug, name, position: context.collectionOrder.get(name) ?? 0 },
            })
          ).id,
    );
  }
  return ids;
}

/** Creates every category and collection the plan needs, once and in file order, before products run side by side. */
export async function ensureTaxonomy(
  tx: Tx,
  plan: { products: ProductPlan[] },
  orders: Pick<RunContext, "categoryOrder" | "collectionOrder">,
): Promise<void> {
  const context = { now: new Date(), productOrder: 0, ...orders };
  for (const product of plan.products) {
    await ensureCategory(tx, product.categoryPath, context);
    await ensureCollections(tx, product.collections, context);
  }
}

/** A SKU already used by another product is refused, never moved. */
export async function skuConflict(tx: Tx, plan: ProductPlan): Promise<string | null> {
  const owners = await tx.variant.findMany({
    where: { sku: { in: plan.variants.map((variant) => variant.sku) } },
    select: { sku: true, product: { select: { code: true } } },
  });
  const other = owners.find((owner) => owner.product.code !== plan.code);
  return other ? `sku ${other.sku} already belongs to product ${other.product.code}` : null;
}

export async function writeProduct(
  tx: Tx,
  plan: ProductPlan,
  context: RunContext,
  assetOf: (file: string) => ProductAsset | undefined,
): Promise<ProductResult> {
  const weaver = await tx.weaver.findUnique({ where: { code: plan.weaverCode }, select: { id: true } });
  if (!weaver) throw new ConflictError(`weaver ${plan.weaverCode} is not in the database`);

  const existing = await tx.product.findUnique({
    where: { code: plan.code },
    include: { variants: true, images: true, collections: true },
  });

  const conflict = await skuConflict(tx, plan);
  if (conflict) throw new ConflictError(conflict);

  const categoryId = await ensureCategory(tx, plan.categoryPath, context);
  const fields = {
    name: plan.name,
    categoryId,
    weaverId: weaver.id,
    productType: plan.productType,
    description: plan.description,
    craft: plan.craft,
    weave: plan.weave,
    state: plan.state,
    region: plan.region,
    fabric: plan.fabric,
    occasion: plan.occasion,
    care: plan.care,
    technique: plan.technique,
    materials: plan.materials,
    specifications: plan.specifications,
    dimensions: plan.dimensions,
    neckline: plan.neckline,
    sleeveStyle: plan.sleeveStyle,
    backStyle: plan.backStyle,
    lining: plan.lining,
    closure: plan.closure,
    process: plan.process,
    memberOnly: plan.memberOnly,
    stitchingAllowed: plan.stitchingAllowed,
    stitchingOptions: plan.stitchingOptions,
    customColourAllowed: plan.customColourAllowed,
    tryOnAllowed: plan.tryOnAllowed,
  };
  const data = { ...fields, stitchingOptions: jsonOrNull(plan.stitchingOptions) };

  let changed = false;
  let productId: string;
  if (!existing) {
    const slug = await freeSlug(
      async (candidate) => (await tx.product.findUnique({ where: { slug: candidate } })) !== null,
      slugify(plan.name),
      plan.code,
    );
    // New products go live at once (PRD-03 J09). An existing product keeps its
    // status, so a product a manager withdrew is not republished by a re-run.
    productId = (
      await tx.product.create({
        data: { code: plan.code, slug, status: "PUBLISHED", publishedAt: context.now, ...data },
      })
    ).id;
    changed = true;
  } else {
    productId = existing.id;
    if (canon(fields) !== canon(pick(existing, fields))) {
      await tx.product.update({ where: { id: existing.id }, data });
      changed = true;
    }
  }

  // Variants. A SKU in the file is created or updated; one missing from it is left alone.
  const variants: Tally = { created: 0, updated: 0, unchanged: 0 };
  const idBySku = new Map<string, string>();
  const known = new Map((existing?.variants ?? []).map((variant) => [variant.sku, variant]));
  for (const variant of plan.variants) {
    const found = known.get(variant.sku);
    const measurements = variant.measurements;
    if (!found) {
      const created = await tx.variant.create({
        data: {
          productId,
          sku: variant.sku,
          colour: variant.colour,
          size: variant.size,
          pricePaise: variant.pricePaise,
          measurements: jsonOrNull(measurements),
        },
      });
      idBySku.set(variant.sku, created.id);
      variants.created += 1;
      continue;
    }
    idBySku.set(variant.sku, found.id);
    if (
      found.colour !== variant.colour ||
      found.size !== variant.size ||
      found.pricePaise !== variant.pricePaise ||
      canon(found.measurements) !== canon(measurements)
    ) {
      await tx.variant.update({
        where: { id: found.id },
        data: {
          colour: variant.colour,
          size: variant.size,
          pricePaise: variant.pricePaise,
          measurements: jsonOrNull(measurements),
        },
      });
      variants.updated += 1;
    } else {
      variants.unchanged += 1;
    }
  }
  if (variants.created + variants.updated > 0) changed = true;

  // Pictures. The file owns the gallery: pictures dropped from it are removed.
  const wantedImages = plan.images.map((image) => {
    const asset = assetOf(image.file);
    if (!asset) throw new ConflictError(`picture ${image.file} was not prepared`);
    return {
      asset,
      fields: {
        role: asset.role,
        altText: image.altText,
        position: image.position,
        variantId: image.variantSku ? (idBySku.get(image.variantSku) ?? null) : null,
        isTryOn: image.isTryOn,
        ...pictureFields(asset.prepared),
        sourceWidth: asset.sourceWidth,
        sourceHeight: asset.sourceHeight,
        masterWidth: asset.prepared.master.width,
        masterHeight: asset.prepared.master.height,
        enlarged: asset.enlarged,
      },
    };
  });
  const currentImages = new Map((existing?.images ?? []).map((image) => [image.identifier, image]));
  for (const { asset, fields: image } of wantedImages) {
    const found = currentImages.get(asset.prepared.identifier);
    let imageId: string;
    if (!found) {
      imageId = (await tx.productImage.create({ data: { productId, identifier: asset.prepared.identifier, ...image } })).id;
      changed = true;
    } else {
      imageId = found.id;
      if (canon(image) !== canon(pick(found, image))) {
        await tx.productImage.update({ where: { id: found.id }, data: image });
        changed = true;
      }
    }
    if (await syncVariations(tx, { productImageId: imageId }, asset.prepared)) changed = true;
  }
  const keepIds = new Set(wantedImages.map(({ asset }) => asset.prepared.identifier));
  const staleImages = [...currentImages.values()].filter((image) => !keepIds.has(image.identifier));
  if (staleImages.length) {
    await tx.productImage.deleteMany({ where: { id: { in: staleImages.map((image) => image.id) } } });
    changed = true;
  }

  // Collections. The file owns the list of collections this product is in.
  const collectionIds = await ensureCollections(tx, plan.collections, context);
  const currentLinks = new Map((existing?.collections ?? []).map((link) => [link.collectionId, link]));
  for (const collectionId of collectionIds) {
    const found = currentLinks.get(collectionId);
    if (!found) {
      await tx.collectionProduct.create({
        data: { collectionId, productId, position: context.productOrder },
      });
      changed = true;
    } else if (found.position !== context.productOrder) {
      await tx.collectionProduct.update({
        where: { collectionId_productId: { collectionId, productId } },
        data: { position: context.productOrder },
      });
      changed = true;
    }
  }
  const staleLinks = [...currentLinks.keys()].filter((id) => !collectionIds.includes(id));
  if (staleLinks.length) {
    await tx.collectionProduct.deleteMany({ where: { productId, collectionId: { in: staleLinks } } });
    changed = true;
  }

  // Any change, prices and photos included, makes an editor still open on the old record refuse to save.
  if (existing && changed) await tx.product.update({ where: { id: productId }, data: { version: { increment: 1 } } });

  await ensureTerms(tx, productId);

  return { action: !existing ? "created" : changed ? "updated" : "unchanged", variants };
}

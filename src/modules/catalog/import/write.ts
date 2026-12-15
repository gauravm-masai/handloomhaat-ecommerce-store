// Writes one weaver or one whole product inside the transaction it is given.
// Everything compares before it writes, so a second run of the same file
// changes nothing and reports "unchanged".

import { Prisma } from "@/generated/prisma/client";
import { UserError } from "./errors";
import type { ProductPlan, WeaverPlan } from "./plan";
import { slugify } from "./slug";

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

export async function writeWeaver(tx: Tx, plan: WeaverPlan): Promise<Action> {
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
  const wanted = plan.portfolio.map((item, position) => ({
    imageKey: weaverKey(plan.code, item.file),
    altText: item.altText,
    caption: item.caption,
    position,
  }));
  const current = new Map((existing?.portfolioItems ?? []).map((item) => [item.imageKey, item]));
  for (const item of wanted) {
    const found = current.get(item.imageKey);
    if (!found) {
      await tx.portfolioItem.create({ data: { weaverId, ...item } });
      changed = true;
    } else if (
      found.altText !== item.altText ||
      found.caption !== item.caption ||
      found.position !== item.position
    ) {
      await tx.portfolioItem.update({ where: { id: found.id }, data: item });
      changed = true;
    }
  }
  const keep = new Set(wanted.map((item) => item.imageKey));
  const stale = [...current.values()].filter((item) => !keep.has(item.imageKey));
  if (stale.length) {
    await tx.portfolioItem.deleteMany({ where: { id: { in: stale.map((item) => item.id) } } });
    changed = true;
  }

  return !existing ? "created" : changed ? "updated" : "unchanged";
}

export const weaverKey = (weaverCode: string, file: string) => `weavers/${weaverCode}/${file}`;
export const productKey = (productCode: string, file: string) => `products/${productCode}/${file}`;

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
      await tx.product.update({ where: { id: existing.id }, data: { ...data, version: { increment: 1 } } });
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
  const wantedImages = plan.images.map((image) => ({
    objectKey: productKey(plan.code, image.file),
    altText: image.altText,
    position: image.position,
    variantId: image.variantSku ? (idBySku.get(image.variantSku) ?? null) : null,
    isTryOn: image.isTryOn,
  }));
  const currentImages = new Map((existing?.images ?? []).map((image) => [image.objectKey, image]));
  for (const image of wantedImages) {
    const found = currentImages.get(image.objectKey);
    if (!found) {
      await tx.productImage.create({ data: { productId, ...image } });
      changed = true;
    } else if (
      found.altText !== image.altText ||
      found.position !== image.position ||
      found.variantId !== image.variantId ||
      found.isTryOn !== image.isTryOn
    ) {
      await tx.productImage.update({ where: { id: found.id }, data: image });
      changed = true;
    }
  }
  const keepKeys = new Set(wantedImages.map((image) => image.objectKey));
  const staleImages = [...currentImages.values()].filter((image) => !keepKeys.has(image.objectKey));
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

  return { action: !existing ? "created" : changed ? "updated" : "unchanged", variants };
}

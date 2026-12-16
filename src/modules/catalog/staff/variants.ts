// A product's SKUs. Saved as part of the product, inside its transaction and version check,
// and listed across every product for the Variants & prices screen.
import "server-only";
import type { Prisma, ProductStatus } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { coverFirst } from "@/modules/catalog/cover";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { filterOptions, mayViewPrices, productWhere, type DirectoryOptions } from "./products";
import { PRODUCT_PAGE_SIZE, productQuerySchema, type ProductQuery } from "./query";
import { paiseToRupees, rupeesToPaise, variantProblem, type VariantInput, type VariantProblem } from "./variant-rules";

export type EditorVariant = { id: string; sku: string; colour: string; size: string; price: string | null; active: boolean };

export const variantSelect = { id: true, sku: true, colour: true, size: true, pricePaise: true, active: true } satisfies Prisma.VariantSelect;
type StoredVariant = Prisma.VariantGetPayload<{ select: typeof variantSelect }>;

export const toEditorVariant = ({ pricePaise, ...v }: StoredVariant, showPrices: boolean): EditorVariant => ({ ...v, price: showPrices ? paiseToRupees(pricePaise) : null });

export type VariantSaveProblem = VariantProblem["problem"] | "identity" | "live-sku" | "grant";
export type VariantPlan = {
  create: VariantInput[];
  update: { id: string; pricePaise: bigint; active: boolean }[];
  /** Nothing refers to these, so they go. */
  remove: string[];
  /** SKUs that must stay for carts and orders, and stop being offered. */
  retire: string[];
  changes: Prisma.InputJsonValue;
};
type Planned = { ok: true; plan: VariantPlan } | { ok: false; problem: VariantSaveProblem; missing?: string[] };

/** Checks the whole list against what is stored and the actor's grants. Writes nothing. */
export async function planVariants(tx: Prisma.TransactionClient, actorId: string, productId: string | null, status: ProductStatus, wanted: VariantInput[]): Promise<Planned> {
  const stored = productId ? await tx.variant.findMany({ where: { productId }, select: { ...variantSelect, _count: { select: { cartLines: true, orderItems: true } } } }) : [];
  const byId = new Map(stored.map((v) => [v.id, v]));
  if (wanted.some((v) => v.id && !byId.has(v.id))) return { ok: false, problem: "identity" };
  // A SKU keeps its code, colour and size for life: carts and orders point at it.
  const renamed = wanted.filter((v) => v.id && (v.sku !== byId.get(v.id)!.sku || v.colour !== byId.get(v.id)!.colour || v.size !== byId.get(v.id)!.size));
  if (renamed.length) return { ok: false, problem: "identity", missing: renamed.map((v) => v.sku) };

  const listed = new Set(wanted.flatMap((v) => v.id ?? []));
  const dropped = stored.filter((v) => !listed.has(v.id));
  const referenced = dropped.filter((v) => v._count.cartLines + v._count.orderItems > 0);
  const remove = dropped.filter((v) => !referenced.includes(v)).map((v) => v.id);
  const retire = referenced.filter((v) => v.active).map((v) => v.id);

  // Retired SKUs still hold their code and their colour and size.
  const all = [...wanted, ...referenced.map((v) => ({ id: v.id, sku: v.sku, colour: v.colour, size: v.size, price: paiseToRupees(v.pricePaise), active: false }))];
  const problem = variantProblem(all);
  if (problem) return { ok: false, problem: problem.problem, missing: problem.skus };

  const create = wanted.filter((v) => !v.id);
  if (create.length) {
    const taken = await tx.variant.findMany({ where: { sku: { in: create.map((v) => v.sku), mode: "insensitive" }, id: { notIn: remove } }, select: { sku: true } });
    if (taken.length) return { ok: false, problem: "duplicate", missing: taken.map((v) => v.sku) };
  }
  if (status === "PUBLISHED" && !wanted.some((v) => v.active)) return { ok: false, problem: "live-sku" };

  const update = wanted.flatMap((v) => {
    if (!v.id) return [];
    const now = byId.get(v.id)!;
    const pricePaise = rupeesToPaise(v.price)!;
    return pricePaise !== now.pricePaise || v.active !== now.active ? [{ id: v.id, pricePaise, active: v.active }] : [];
  });
  const repriced = update.filter((u) => u.pricePaise !== byId.get(u.id)!.pricePaise);
  const listChanged = create.length > 0 || remove.length > 0 || retire.length > 0 || update.some((u) => u.active !== byId.get(u.id)!.active);
  const needs = [...(listChanged ? ["catalog.collection.manage"] : []), ...(repriced.length || create.length ? ["catalog.price.change"] : [])];
  for (const permission of needs) {
    const granted = await assertPermission(actorId, permission, tx).then(() => true, () => false);
    if (!granted) return { ok: false, problem: "grant" };
  }

  const changes = {
    added: create.map((v) => ({ sku: v.sku, paise: String(rupeesToPaise(v.price)) })),
    repriced: repriced.map((u) => ({ sku: byId.get(u.id)!.sku, from: String(byId.get(u.id)!.pricePaise), to: String(u.pricePaise) })),
    removed: remove.map((id) => byId.get(id)!.sku),
    retired: retire.map((id) => byId.get(id)!.sku),
  };
  return { ok: true, plan: { create, update, remove, retire, changes } };
}

/** Adds and changes SKUs. Returns the id for each row's key, so photos can point at new ones. */
export async function writeVariants(tx: Prisma.TransactionClient, productId: string, wanted: VariantInput[], plan: VariantPlan): Promise<Map<string, string>> {
  const ids = new Map(wanted.flatMap((v) => (v.id ? [[v.key, v.id] as const] : [])));
  for (const u of plan.update) await tx.variant.update({ where: { id: u.id }, data: { pricePaise: u.pricePaise, active: u.active } });
  if (plan.retire.length) await tx.variant.updateMany({ where: { id: { in: plan.retire } }, data: { active: false } });
  // Its photos are let go first: deleting a SKU would take them with it.
  if (plan.remove.length) {
    await tx.productImage.updateMany({ where: { variantId: { in: plan.remove } }, data: { variantId: null } });
    await tx.variant.deleteMany({ where: { id: { in: plan.remove } } });
  }
  for (const v of plan.create) {
    const made = await tx.variant.create({ data: { productId, sku: v.sku, colour: v.colour, size: v.size, active: v.active, pricePaise: rupeesToPaise(v.price)! }, select: { id: true } });
    ids.set(v.key, made.id);
  }
  return ids;
}

/** A photo of a SKU no longer offered would be hidden, so it passes to the same colour, or to everyone. */
export async function rehomePhotos(tx: Prisma.TransactionClient, productId: string): Promise<void> {
  const variants = await tx.variant.findMany({ where: { productId }, select: { id: true, colour: true, active: true }, orderBy: { sku: "asc" } });
  for (const off of variants.filter((v) => !v.active)) {
    const heir = off.colour ? variants.find((v) => v.active && v.colour === off.colour) : undefined;
    await tx.productImage.updateMany({ where: { variantId: off.id }, data: { variantId: heir?.id ?? null } });
  }
}

export type VariantRow = {
  id: string;
  sku: string;
  productId: string;
  name: string;
  colour: string;
  size: string;
  active: boolean;
  status: ProductStatus;
  picture: Picture | null;
  pricePaise: number | null;
};
export type VariantDirectoryData = { rows: VariantRow[]; total: number; page: number; pages: number; query: ProductQuery; showPrices: boolean; options: DirectoryOptions };

export async function listVariants(actorId: string, raw: unknown): Promise<VariantDirectoryData> {
  await assertPermission(actorId, "catalog.view");
  const query = productQuerySchema.parse(raw ?? {});
  const db = getDb();
  const [showPrices, { options, categories }] = await Promise.all([mayViewPrices(actorId), filterOptions()]);

  const where: Prisma.VariantWhereInput = { product: productWhere({ ...query, q: "" }, categories) };
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" } as const;
    where.OR = [{ sku: contains }, { product: { name: contains } }, { product: { code: contains } }];
  }
  const total = await db.variant.count({ where });
  const pages = Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const picture = { orderBy: coverFirst, take: 1, select: { baseKey: true, kinds: true, altText: true } } as const;
  const found = await db.variant.findMany({
    where,
    orderBy: [{ product: { name: query.sort } }, { sku: "asc" }],
    skip: (page - 1) * PRODUCT_PAGE_SIZE,
    take: PRODUCT_PAGE_SIZE,
    select: { ...variantSelect, images: picture, product: { select: { id: true, name: true, status: true, images: picture } } },
  });
  const rows = found.map(({ product, images, pricePaise, ...v }): VariantRow => ({
    ...v,
    productId: product.id,
    name: product.name,
    status: product.status,
    picture: toPicture(images[0] ?? product.images[0], "cart"),
    pricePaise: showPrices ? Number(pricePaise) : null,
  }));
  return { rows, total, page, pages, query: { ...query, page }, showPrices, options };
}

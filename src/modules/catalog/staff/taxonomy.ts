// Categories and collections. Every change checks the actor's permission, checks the
// rules and writes the audit entry inside one transaction.
import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { slugify } from "../import/slug";
import { categoryOptions, withDescendants } from "./query";
import { categorySchema, collectionSchema, freeSlug, nameKey, parentProblem } from "./taxonomy-rules";

const VIEW = "catalog.collection.view";
const MANAGE = "catalog.collection.manage";

export type PickableProduct = { id: string; code: string; name: string; published: boolean; categoryId: string | null };
export type CategoryRow = { id: string; name: string; label: string; parentId: string | null; ownProducts: number; totalProducts: number };
export type CollectionRow = { id: string; name: string; productIds: string[]; usedByOffer: boolean };

export type TaxonomyProblem = "name" | "duplicate" | "cycle" | "depth" | "missing" | "products" | "reassign" | "offer";
export type TaxonomyResult = { ok: true; id: string } | { ok: false; problem: TaxonomyProblem };
const fail = (problem: TaxonomyProblem): TaxonomyResult => ({ ok: false, problem });

const nodes = (db: Prisma.TransactionClient) => db.category.findMany({ select: { id: true, name: true, parentId: true, position: true, slug: true } });

const pickable = async (): Promise<PickableProduct[]> => {
  const rows = await getDb().product.findMany({ select: { id: true, code: true, name: true, status: true, categoryId: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
  return rows.map(({ status, ...p }) => ({ ...p, published: status === "PUBLISHED" }));
};

export async function listCategories(actorId: string): Promise<{ rows: CategoryRow[]; products: PickableProduct[] }> {
  await assertPermission(actorId, VIEW);
  const [all, products] = await Promise.all([nodes(getDb()), pickable()]);
  const own = new Map<string, number>();
  for (const p of products) if (p.categoryId) own.set(p.categoryId, (own.get(p.categoryId) ?? 0) + 1);
  const rows = categoryOptions(all).map(({ id, label }) => {
    const node = all.find((c) => c.id === id)!;
    return {
      id,
      label,
      name: node.name,
      parentId: node.parentId,
      ownProducts: own.get(id) ?? 0,
      totalProducts: withDescendants(all, id).reduce((sum, c) => sum + (own.get(c) ?? 0), 0),
    };
  });
  return { rows, products };
}

export async function listCollections(actorId: string): Promise<{ rows: CollectionRow[]; products: PickableProduct[] }> {
  await assertPermission(actorId, VIEW);
  const [found, products] = await Promise.all([
    getDb().collection.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true, products: { select: { productId: true }, orderBy: [{ position: "asc" }, { productId: "asc" }] }, _count: { select: { offers: true } } },
    }),
    pickable(),
  ]);
  return { rows: found.map((c) => ({ id: c.id, name: c.name, productIds: c.products.map((p) => p.productId), usedByOffer: c._count.offers > 0 })), products };
}

/** One category or collection change at a time, so two cannot make a loop or take one name. */
function change(actorId: string, work: (tx: Prisma.TransactionClient) => Promise<TaxonomyResult>): Promise<TaxonomyResult> {
  return getDb().$transaction(
    async (tx) => {
      await assertPermission(actorId, MANAGE, tx);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalog.taxonomy'))`;
      return work(tx);
    },
    { timeout: 30_000 },
  );
}

const moveProducts = (tx: Prisma.TransactionClient, where: Prisma.ProductWhereInput, categoryId: string) =>
  tx.product.updateMany({ where, data: { categoryId, version: { increment: 1 } } });

/** Create a category (no id) or change one. The products given are moved into it. */
export async function saveCategory(actorId: string, categoryId: string | null, raw: unknown): Promise<TaxonomyResult> {
  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) return fail("name");
  if (categoryId && !z.uuid().safeParse(categoryId).success) return fail("missing");
  const { name, parentId, productIds } = parsed.data;

  return change(actorId, async (tx) => {
    const all = await nodes(tx);
    const current = categoryId ? all.find((c) => c.id === categoryId) : undefined;
    if (categoryId && !current) return fail("missing");
    const problem = parentProblem(all, categoryId, parentId);
    if (problem) return fail(problem);
    if (all.some((c) => c.id !== categoryId && c.parentId === parentId && nameKey(c.name) === nameKey(name))) return fail("duplicate");
    // A new category goes live at once, so it starts with something a shopper can see.
    if (!categoryId && productIds.length === 0) return fail("products");
    const moving = await tx.product.findMany({ where: { id: { in: productIds } }, select: { id: true, code: true, status: true, categoryId: true } });
    if (moving.length !== productIds.length || moving.some((p) => p.status !== "PUBLISHED" && !categoryId)) return fail("products");

    let id = categoryId;
    if (current) {
      // The address stays as it was, so links and the import file keep working.
      await tx.category.update({ where: { id: current.id }, data: { name, parentId } });
    } else {
      const parent = all.find((c) => c.id === parentId);
      const slug = freeSlug([parent?.slug, slugify(name)].filter(Boolean).join("-"), new Set(all.map((c) => c.slug)));
      const position = Math.max(-1, ...all.filter((c) => c.parentId === parentId).map((c) => c.position)) + 1;
      id = (await tx.category.create({ data: { name, slug, parentId, position }, select: { id: true } })).id;
    }
    if (productIds.length) await moveProducts(tx, { id: { in: productIds } }, id!);
    await audit(tx, actorId, {
      action: categoryId ? "category.update" : "category.create",
      target: `category:${id}`,
      before: current ? { name: current.name, parentId: current.parentId } : undefined,
      after: { name, parentId, moved: moving.map((p) => ({ code: p.code, from: p.categoryId })) },
    });
    return { ok: true, id: id! };
  });
}

/** Remove a category. Anything in it first moves to the category given. */
export async function removeCategory(actorId: string, categoryId: string, moveTo: string | null): Promise<TaxonomyResult> {
  if (!z.uuid().safeParse(categoryId).success || (moveTo && !z.uuid().safeParse(moveTo).success)) return fail("missing");

  return change(actorId, async (tx) => {
    const all = await nodes(tx);
    const current = all.find((c) => c.id === categoryId);
    if (!current) return fail("missing");
    const children = all.filter((c) => c.parentId === categoryId);
    const products = await tx.product.count({ where: { categoryId } });
    if (children.length || products) {
      if (!moveTo || !all.some((c) => c.id === moveTo) || withDescendants(all, categoryId).includes(moveTo)) return fail("reassign");
      for (const child of children) {
        const problem = parentProblem(all, child.id, moveTo);
        if (problem) return fail(problem);
        if (all.some((c) => c.parentId === moveTo && c.id !== categoryId && nameKey(c.name) === nameKey(child.name))) return fail("duplicate");
      }
      await tx.category.updateMany({ where: { parentId: categoryId }, data: { parentId: moveTo } });
      await moveProducts(tx, { categoryId }, moveTo);
    }
    await tx.category.delete({ where: { id: categoryId } });
    await audit(tx, actorId, { action: "category.remove", target: `category:${categoryId}`, before: { name: current.name, products, children: children.length }, after: { movedTo: moveTo } });
    return { ok: true, id: categoryId };
  });
}

/** Create a collection (no id) or change one. The product list is the whole membership, in order. */
export async function saveCollection(actorId: string, collectionId: string | null, raw: unknown): Promise<TaxonomyResult> {
  const parsed = collectionSchema.safeParse(raw);
  if (!parsed.success) return fail("name");
  if (collectionId && !z.uuid().safeParse(collectionId).success) return fail("missing");
  const { name, productIds } = parsed.data;

  return change(actorId, async (tx) => {
    const all = await tx.collection.findMany({ select: { id: true, name: true, slug: true, position: true } });
    const current = collectionId ? all.find((c) => c.id === collectionId) : undefined;
    if (collectionId && !current) return fail("missing");
    if (all.some((c) => c.id !== collectionId && nameKey(c.name) === nameKey(name))) return fail("duplicate");
    if ((await tx.product.count({ where: { id: { in: productIds } } })) !== productIds.length) return fail("products");

    const id = current
      ? (await tx.collection.update({ where: { id: current.id }, data: { name }, select: { id: true } })).id
      : (
          await tx.collection.create({
            data: { name, slug: freeSlug(slugify(name), new Set(all.map((c) => c.slug))), position: Math.max(-1, ...all.map((c) => c.position)) + 1 },
            select: { id: true },
          })
        ).id;
    const before = (await tx.collectionProduct.findMany({ where: { collectionId: id }, select: { productId: true }, orderBy: { position: "asc" } })).map((l) => l.productId);
    // Only this collection's links are rewritten; products and other collections are untouched.
    await tx.collectionProduct.deleteMany({ where: { collectionId: id } });
    await tx.collectionProduct.createMany({ data: productIds.map((productId, position) => ({ collectionId: id, productId, position })) });
    const changed = [...before.filter((p) => !productIds.includes(p)), ...productIds.filter((p) => !before.includes(p))];
    await tx.product.updateMany({ where: { id: { in: changed } }, data: { version: { increment: 1 } } });
    await audit(tx, actorId, {
      action: collectionId ? "collection.update" : "collection.create",
      target: `collection:${id}`,
      before: current ? { name: current.name, productIds: before } : undefined,
      after: { name, productIds },
    });
    return { ok: true, id };
  });
}

export async function removeCollection(actorId: string, collectionId: string): Promise<TaxonomyResult> {
  if (!z.uuid().safeParse(collectionId).success) return fail("missing");
  return change(actorId, async (tx) => {
    const current = await tx.collection.findUnique({ where: { id: collectionId }, select: { name: true, _count: { select: { offers: true, products: true } } } });
    if (!current) return fail("missing");
    if (current._count.offers > 0) return fail("offer");
    await tx.product.updateMany({ where: { collections: { some: { collectionId } } }, data: { version: { increment: 1 } } });
    await tx.collection.delete({ where: { id: collectionId } });
    await audit(tx, actorId, { action: "collection.remove", target: `collection:${collectionId}`, before: { name: current.name, products: current._count.products } });
    return { ok: true, id: collectionId };
  });
}

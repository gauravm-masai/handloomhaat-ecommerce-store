// The staff view of the catalogue: every status, unlike the storefront's visibility rule.
// The actor comes from the server's session and the permission is checked here.
import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import type { Prisma, ProductStatus } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { categoryOptions, PRODUCT_PAGE_SIZE, productQuerySchema, withDescendants, type CategoryNode, type ProductQuery } from "./query";

export type ProductRow = {
  id: string;
  code: string;
  slug: string;
  name: string;
  status: ProductStatus;
  memberOnly: boolean;
  weave: string | null;
  fabric: string | null;
  cover: Picture | null;
  skuCount: number;
  /** Lowest active price in paise. Null when there is none, or the actor may not see prices. */
  pricePaise: number | null;
};

type Option = { id: string; label: string };
export type ProductDirectoryData = {
  rows: ProductRow[];
  total: number;
  page: number;
  pages: number;
  query: ProductQuery;
  showPrices: boolean;
  options: DirectoryOptions;
};
export type DirectoryOptions = { categories: Option[]; collections: Option[]; weaves: string[]; fabrics: string[]; states: string[] };

/** Prices go only to those who may see them (PRD-03 section 2). */
export async function mayViewPrices(actorId: string): Promise<boolean> {
  const found = await getDb().staffUser.findFirst({
    where: { id: actorId, roles: { some: { role: { retiredAt: null, permissions: { some: { permission: { code: { in: ["catalog.price.view", "catalog.price.change"] } } } } } } } },
    select: { id: true },
  });
  return Boolean(found);
}

/** One product's lowest active price: null when there is none, undefined when the actor may not see it. */
export async function lowestPrice(actorId: string, productId: string): Promise<number | null | undefined> {
  await assertPermission(actorId, "catalog.view");
  if (!(await mayViewPrices(actorId))) return undefined;
  const found = await getDb().variant.aggregate({ where: { productId, active: true }, _min: { pricePaise: true } });
  return found._min.pricePaise === null ? null : Number(found._min.pricePaise);
}

/** The filters' choices, taken from what the catalogue holds. */
export async function filterOptions(): Promise<{ options: DirectoryOptions; categories: CategoryNode[] }> {
  const db = getDb();
  const distinct = async (field: "weave" | "fabric" | "state") => {
    const rows = await db.product.findMany({ distinct: [field], select: { weave: true, fabric: true, state: true }, orderBy: { [field]: "asc" } });
    return rows.flatMap((r) => r[field] ?? []);
  };
  const [categories, collections, weaves, fabrics, states] = await Promise.all([
    db.category.findMany({ select: { id: true, name: true, parentId: true, position: true } }),
    db.collection.findMany({ select: { id: true, name: true }, orderBy: [{ position: "asc" }, { name: "asc" }] }),
    distinct("weave"),
    distinct("fabric"),
    distinct("state"),
  ]);
  return { options: { categories: categoryOptions(categories), collections: collections.map((c) => ({ id: c.id, label: c.name })), weaves, fabrics, states }, categories };
}

/** Every filter narrows the result (AND). The search matches any of name, code or SKU. */
export function productWhere(query: ProductQuery, categories: CategoryNode[]): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.category) where.categoryId = { in: withDescendants(categories, query.category) };
  if (query.weave) where.weave = query.weave;
  if (query.fabric) where.fabric = query.fabric;
  if (query.state) where.state = query.state;
  if (query.collection) where.collections = { some: { collectionId: query.collection } };
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" } as const;
    where.OR = [{ name: contains }, { code: contains }, { variants: { some: { sku: contains } } }];
  }
  return where;
}

export async function listProducts(actorId: string, raw: unknown): Promise<ProductDirectoryData> {
  await assertPermission(actorId, "catalog.view");
  const query = productQuerySchema.parse(raw ?? {});
  const db = getDb();
  const [showPrices, { options, categories }] = await Promise.all([mayViewPrices(actorId), filterOptions()]);
  const where = productWhere(query, categories);

  const total = await db.product.count({ where });
  const pages = Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const found = await db.product.findMany({
    where,
    orderBy: [{ name: query.sort }, { id: "asc" }],
    skip: (page - 1) * PRODUCT_PAGE_SIZE,
    take: PRODUCT_PAGE_SIZE,
    select: {
      id: true,
      code: true,
      slug: true,
      name: true,
      status: true,
      memberOnly: true,
      weave: true,
      fabric: true,
      images: { orderBy: [...coverFirst, { id: "asc" }], take: 1, select: { baseKey: true, kinds: true, altText: true } },
      variants: { where: { active: true }, select: { pricePaise: true } },
    },
  });

  const rows = found.map(({ images, variants, ...product }): ProductRow => {
    const prices = variants.map((v) => Number(v.pricePaise));
    return { ...product, cover: toPicture(images[0], "cart"), skuCount: variants.length, pricePaise: showPrices && prices.length ? Math.min(...prices) : null };
  });

  return {
    rows,
    total,
    page,
    pages,
    query: { ...query, page },
    showPrices,
    options,
  };
}

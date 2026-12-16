// Categories and collections against the development database. It makes its own fictional
// products, categories, collections and staff, moves only those, and removes them.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { listCategories, removeCategory, removeCollection, saveCategory, saveCollection } from "@/modules/catalog/staff/taxonomy";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `staffcatalog-tax${stamp}`;
let catalog = "";
let marketing = "";
let published = "";
let second = "";
let draft = "";

async function actor(name: string, roleCode: string) {
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid` }, select: { id: true } });
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  return user.id;
}
// The database accepts a published product only when it is complete. These have no SKU,
// so the store never lists them.
let complete: { categoryId: string; weaverId: string; weave: string; state: string; fabric: string };
const product = async (n: number, status: "PUBLISHED" | "DRAFT") =>
  (await db.product.create({ data: { code: `TEST-${stamp}-${n}`, slug: `test-${stamp}-${n}`, name: `Test piece ${stamp} ${n}`, status, ...(status === "PUBLISHED" ? complete : {}) }, select: { id: true } })).id;
const categoryOf = async (id: string) => (await db.product.findUniqueOrThrow({ where: { id }, select: { categoryId: true } })).categoryId;
const made = async (result: Awaited<ReturnType<typeof saveCategory>>) => {
  if (!result.ok) throw new Error(result.problem);
  return result.id;
};

beforeAll(async () => {
  await seedRoles(db);
  catalog = await actor("catalog", ROLE_CODES.catalog);
  marketing = await actor("marketing", ROLE_CODES.marketing);
  const home = await db.category.create({ data: { name: `Home ${stamp}`, slug: `home-${stamp}` }, select: { id: true } });
  const weaver = await db.weaver.findFirstOrThrow({ select: { id: true } });
  complete = { categoryId: home.id, weaverId: weaver.id, weave: "Jamdani", state: "West Bengal", fabric: "Cotton" };
  published = await product(1, "PUBLISHED");
  second = await product(2, "PUBLISHED");
  draft = await product(3, "DRAFT");
});

afterAll(async () => {
  const ids = [published, second, draft];
  await db.collection.deleteMany({ where: { name: { contains: String(stamp) } } });
  await db.product.deleteMany({ where: { id: { in: ids } } });
  // Children before parents.
  for (let i = 0; i < 3; i += 1) await db.category.deleteMany({ where: { name: { contains: String(stamp) }, children: { none: {} } } });
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("categories", () => {
  let parent = "";
  let child = "";

  it("lets Marketing look but not change", async () => {
    await expect(listCategories(marketing)).resolves.toBeTruthy();
    await expect(saveCategory(marketing, null, { name: `No ${stamp}`, parentId: null, productIds: [published] })).rejects.toThrow(AccessDenied);
  });

  it("needs a published product to create one", async () => {
    for (const productIds of [[], [draft]]) {
      expect(await saveCategory(catalog, null, { name: `Empty ${stamp}`, parentId: null, productIds })).toEqual({ ok: false, problem: "products" });
    }
    expect(await db.category.count({ where: { name: `Empty ${stamp}` } })).toBe(0);
  });

  it("creates a subcategory, keeps its address on rename and refuses a loop", async () => {
    parent = await made(await saveCategory(catalog, null, { name: `Parent ${stamp}`, parentId: null, productIds: [published] }));
    child = await made(await saveCategory(catalog, null, { name: `Child ${stamp}`, parentId: parent, productIds: [second] }));
    const { rows } = await listCategories(catalog);
    expect(rows.find((r) => r.id === parent)).toMatchObject({ ownProducts: 1, totalProducts: 2 });

    await made(await saveCategory(catalog, child, { name: `Renamed ${stamp}`, parentId: parent, productIds: [] }));
    expect(await db.category.findUniqueOrThrow({ where: { id: child } })).toMatchObject({ slug: `parent-${stamp}-child-${stamp}`, name: `Renamed ${stamp}` });
    expect(await categoryOf(second)).toBe(child);

    expect(await saveCategory(catalog, parent, { name: `Parent ${stamp}`, parentId: child, productIds: [] })).toEqual({ ok: false, problem: "cycle" });
  });

  it("asks where things go before removing one that is in use", async () => {
    expect(await removeCategory(catalog, child, null)).toEqual({ ok: false, problem: "reassign" });
    expect(await removeCategory(catalog, parent, child)).toEqual({ ok: false, problem: "reassign" });
    await made(await removeCategory(catalog, child, parent));
    expect(await categoryOf(second)).toBe(parent);
    expect(await db.category.count({ where: { id: child } })).toBe(0);
  });
});

describe("collections", () => {
  it("keeps each collection's membership and order separate", async () => {
    const first = await made(await saveCollection(catalog, null, { name: `Edit A ${stamp}`, productIds: [published, second] }));
    const other = await made(await saveCollection(catalog, null, { name: `Edit B ${stamp}`, productIds: [published] }));
    const members = async (collectionId: string) => (await db.collectionProduct.findMany({ where: { collectionId }, orderBy: { position: "asc" } })).map((l) => l.productId);

    await made(await saveCollection(catalog, first, { name: `Edit A ${stamp}`, productIds: [second, published] }));
    expect(await members(first)).toEqual([second, published]);
    await made(await saveCollection(catalog, first, { name: `Edit A ${stamp}`, productIds: [second] }));
    expect(await members(other)).toEqual([published]);
    expect(await db.product.count({ where: { id: published } })).toBe(1);

    expect(await saveCollection(catalog, null, { name: ` edit a ${stamp}`, productIds: [] })).toEqual({ ok: false, problem: "duplicate" });
    await made(await removeCollection(catalog, first));
    expect(await members(other)).toEqual([published]);
  });
});

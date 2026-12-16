// SKUs and prices against the development database, on one fictional draft and a fictional
// shopper's bag. Everything it makes is removed afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { getProductForEdit, saveProduct } from "@/modules/catalog/staff/editor";
import type { ProductInput } from "@/modules/catalog/staff/editor-rules";
import { listVariants } from "@/modules/catalog/staff/variants";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `staffsku${stamp}`;
const SKU = `TEST-${stamp}`;
let catalog = "";
let editor = "";
let marketing = "";
let id = "";
let customer = "";

const blank: ProductInput = {
  name: `SKU test piece ${stamp}`, categoryId: null, productType: "", description: "", weave: "", fabric: "", state: "", region: "", craft: "", occasion: "",
  technique: "", materials: "", dimensions: "", specifications: "", process: "", care: "",
  collectionIds: [], images: [], coverId: null, tryOnAllowed: false, tryOnImageId: null,
};
const row = (sku: string, colour: string, price: string, known?: string) => ({ key: known ?? sku, id: known ?? null, sku, colour, size: "", price, active: true });

async function actor(who: string, roleId: string) {
  const user = await db.staffUser.create({ data: { name: who, email: `${who}.${marker}@staff-test.invalid` }, select: { id: true } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId } });
  return user.id;
}
const roleId = async (code: string) => (await db.role.findUniqueOrThrow({ where: { code }, select: { id: true } })).id;

async function save(variants: ProductInput["variants"], by = catalog) {
  const p = (await getProductForEdit(catalog, id))!;
  return saveProduct(by, id, p.version, { ...blank, variants });
}
const skus = async () => db.variant.findMany({ where: { productId: id }, orderBy: { sku: "asc" }, select: { id: true, sku: true, colour: true, pricePaise: true, active: true } });

beforeAll(async () => {
  await seedRoles(db);
  catalog = await actor("catalog", await roleId(ROLE_CODES.catalog));
  marketing = await actor("marketing", await roleId(ROLE_CODES.marketing));
  // May edit content, but not prices or the SKU list.
  const custom = await db.role.create({ data: { code: `custom_${marker}`, name: `Content editor ${marker}` }, select: { id: true } });
  const grants = await db.permission.findMany({ where: { code: { in: ["catalog.view", "catalog.edit", "catalog.price.view"] } } });
  await db.rolePermission.createMany({ data: grants.map((g) => ({ roleId: custom.id, permissionId: g.id })) });
  editor = await actor("editor", custom.id);
  const made = await saveProduct(catalog, null, 0, blank);
  if (!made.ok) throw new Error(made.problem);
  id = made.id;
});

afterAll(async () => {
  if (customer) {
    await db.cartLine.deleteMany({ where: { customerId: customer } });
    await db.customer.delete({ where: { id: customer } });
  }
  const ids = (await db.product.findMany({ where: { name: blank.name }, select: { id: true } })).map((p) => p.id);
  await db.variant.deleteMany({ where: { productId: { in: ids } } });
  await db.product.deleteMany({ where: { id: { in: ids } } });
  // Staff first: the role cannot go while someone holds it.
  await purgeStaff(db, marker);
  await db.role.deleteMany({ where: { code: `custom_${marker}` } });
  await db.$disconnect();
});

describe("variants and prices", () => {
  it("adds SKUs with exact prices and lists them across the catalogue", async () => {
    const result = await save([row(`${SKU}-red`, "Red", "4250.50"), row(`${SKU}-BLUE`, "Blue", "5000")]);
    expect(result).toMatchObject({ ok: true, variants: [{ price: "5000" }, { price: "4250.50" }] });
    expect((await skus()).map((v) => [v.sku, v.pricePaise])).toEqual([[`${SKU}-BLUE`, 500000n], [`${SKU}-RED`, 425050n]]);
    const list = await listVariants(marketing, { q: `${SKU}-red` });
    expect(list.rows).toMatchObject([{ sku: `${SKU}-RED`, colour: "Red", pricePaise: 425050 }]);
  });

  it("refuses bad prices, taken SKUs and repeated choices, and saves nothing", async () => {
    const [blue, red] = await skus();
    const keep = [row(blue.sku, "Blue", "5000", blue.id), row(red.sku, "Red", "4250.50", red.id)];
    const taken = await db.variant.findFirstOrThrow({ where: { productId: { not: id } }, select: { sku: true } });
    for (const [extra, problem] of [
      [row(`${SKU}-X`, "Green", "0"), "price"],
      [row(taken.sku.toLowerCase(), "Green", "10"), "duplicate"],
      [row(`${SKU}-X`, "red", "10"), "combo"],
      [row(`${SKU}-X`, "", "10"), "optionless"],
    ] as const) {
      expect(await save([...keep, extra]), problem).toMatchObject({ ok: false, problem });
    }
    expect(await save([keep[0], { ...keep[1], colour: "Crimson" }])).toMatchObject({ ok: false, problem: "identity" });
    expect(await skus()).toHaveLength(2);
  });

  it("changes one price only, and only for someone who may", async () => {
    const [blue, red] = await skus();
    const rows = [row(blue.sku, "Blue", "5500", blue.id), row(red.sku, "Red", "4250.50", red.id)];
    expect(await save(rows, editor)).toMatchObject({ ok: false, problem: "grant" });
    expect(await save(rows)).toMatchObject({ ok: true });
    expect((await skus()).map((v) => v.pricePaise)).toEqual([550000n, 425050n]);
  });

  it("retires a SKU a bag holds, keeps its price there, and deletes an unused one", async () => {
    const [blue, red] = await skus();
    customer = (await db.customer.create({ data: { email: `bag.${marker}@shop-test.invalid`, name: "Bag Test", birthDate: new Date("1990-01-01") }, select: { id: true } })).id;
    await db.cartLine.create({ data: { customerId: customer, variantId: red.id, configKey: "plain", configSnapshot: {}, quantity: 1, firstPricePaise: red.pricePaise } });

    expect(await save([])).toMatchObject({ ok: true });
    expect(await skus()).toMatchObject([{ id: red.id, active: false }]);
    expect(await db.variant.count({ where: { id: blue.id } })).toBe(0);

    expect(await save([{ ...row(red.sku, "Red", "4250.50", red.id), active: true }])).toMatchObject({ ok: true });
    expect(await skus()).toMatchObject([{ id: red.id, active: true }]);
  });
});

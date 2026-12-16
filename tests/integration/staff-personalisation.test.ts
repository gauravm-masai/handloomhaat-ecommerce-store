// Personalisation against the development database: one fictional saree draft that is
// published for the bag checks, and a fictional shopper. Everything is removed afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { addLine, getCart } from "@/modules/cart/service";
import { getProductForEdit, saveProduct } from "@/modules/catalog/staff/editor";
import type { ProductInput } from "@/modules/catalog/staff/editor-rules";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `staffper${stamp}`;
const SKU = `TEST-PER-${stamp}`;
// A value of its own, so the menu entry publishing makes can be removed.
const testTerm = `Test term ${stamp}`;
let catalog = "";
let editor = "";
let id = "";
let slug = "";
let customer = "";

const blank: ProductInput = {
  name: `Personalisation test saree ${stamp}`, categoryId: null, productType: "saree", description: "", weave: "", fabric: "", state: "", region: "", craft: "", occasion: "",
  technique: "", materials: "", dimensions: "", specifications: "", process: "", care: "",
  collectionIds: [], images: [], coverId: null, tryOnAllowed: false, tryOnImageId: null,
};
const stitching = { designs: ["Princess cut"], necklines: ["Round", "Boat"], sleeves: ["Sleeveless"], linings: ["Cotton"] };
const choice = { designs: "Princess cut", necklines: "Boat", sleeves: "Sleeveless", linings: "Cotton" };
const on = { customColourAllowed: true, stitchingAllowed: true, stitching };

async function actor(who: string, roleId: string) {
  const user = await db.staffUser.create({ data: { name: who, email: `${who}.${marker}@staff-test.invalid` }, select: { id: true } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId } });
  return user.id;
}
async function save(change: Partial<ProductInput>, by = catalog) {
  const p = (await getProductForEdit(catalog, id))!;
  return saveProduct(by, id, p.version, { ...blank, ...change });
}
const add = (change: { stitching?: typeof choice | null; customColour?: string | null }) =>
  addLine(customer, { slug, sku: SKU, stitching: null, customColour: null, quantity: 1, ...change });

beforeAll(async () => {
  await seedRoles(db);
  catalog = await actor("catalog", (await db.role.findUniqueOrThrow({ where: { code: ROLE_CODES.catalog }, select: { id: true } })).id);
  // May edit content, but not personalisation.
  const custom = await db.role.create({ data: { code: `custom_${marker}`, name: `Content editor ${marker}` }, select: { id: true } });
  const grants = await db.permission.findMany({ where: { code: { in: ["catalog.view", "catalog.edit"] } } });
  await db.rolePermission.createMany({ data: grants.map((g) => ({ roleId: custom.id, permissionId: g.id })) });
  editor = await actor("editor", custom.id);
  const made = await saveProduct(catalog, null, 0, blank);
  if (!made.ok) throw new Error(made.problem);
  id = made.id;
  slug = (await db.product.findUniqueOrThrow({ where: { id }, select: { slug: true } })).slug;
  await db.variant.create({ data: { productId: id, sku: SKU, pricePaise: 1_000_000n } });
  customer = (await db.customer.create({ data: { email: `bag.${marker}@shop-test.invalid`, name: "Bag Test", birthDate: new Date("1990-01-01") }, select: { id: true } })).id;
});

afterAll(async () => {
  if (customer) {
    await db.cartLine.deleteMany({ where: { customerId: customer } });
    await db.customer.delete({ where: { id: customer } });
  }
  if (id) {
    await db.variant.deleteMany({ where: { productId: id } });
    await db.product.deleteMany({ where: { id } });
  }
  await db.taxonomyTerm.deleteMany({ where: { name: testTerm } });
  // Staff first: the role cannot go while someone holds it.
  await purgeStaff(db, marker);
  await db.role.deleteMany({ where: { code: `custom_${marker}` } });
  await db.$disconnect();
});

describe("personalisation", () => {
  it("saves the choices only for someone who may, and only for sarees", async () => {
    expect(await save({ personalisation: on }, editor)).toMatchObject({ ok: false, problem: "grant" });
    expect(await save({ personalisation: on, productType: "kurta" })).toMatchObject({ ok: false, problem: "saree-only" });
    expect(await save({ personalisation: { ...on, stitching: { ...stitching, linings: [] } } })).toMatchObject({ ok: false, problem: "options", missing: ["Linings"] });
    expect(await save({ personalisation: on })).toMatchObject({ ok: true });
    expect((await getProductForEdit(catalog, id))!.personalisation).toEqual(on);
    // Unchanged choices do not need the grant, and leaving them out keeps them.
    expect(await save({ personalisation: on }, editor)).toMatchObject({ ok: true });
    expect(await save({ productType: "kurta" })).toMatchObject({ ok: false, problem: "saree-only" });
  });

  it("keeps each stitched addition apart and accepts a picked shade", async () => {
    await db.product.update({ where: { id }, data: { status: "PUBLISHED", publishedAt: new Date(), categoryId: (await db.category.findFirstOrThrow({ select: { id: true } })).id, weaverId: (await db.weaver.findFirstOrThrow({ select: { id: true } })).id, weave: testTerm, state: testTerm, fabric: testTerm } });
    // A published product must keep these, so later saves send them too.
    Object.assign(blank, { categoryId: (await db.product.findUniqueOrThrow({ where: { id }, select: { categoryId: true } })).categoryId, weave: testTerm, state: testTerm, fabric: testTerm });
    expect(await add({ stitching: choice })).toEqual({ ok: true });
    expect(await add({ stitching: choice })).toEqual({ ok: true });
    expect(await add({ customColour: "#c81020" })).toEqual({ ok: true });
    expect(await add({ customColour: "url(x)" })).toEqual({ ok: false, reason: "invalid" });
    const cart = await getCart(customer);
    expect(cart.lines.map((l) => [l.quantity, l.totalPaise])).toEqual([[1, 1_100_000], [1, 1_100_000], [1, 1_250_000]]);
    expect(cart.blocked).toBe(false);
  });

  it("flags bag lines when a choice is withdrawn", async () => {
    await db.productImage.create({ data: { productId: id, identifier: "test", role: "FRONT", position: 0, altText: "Test", baseKey: `products/test/${stamp}`, masterKey: `products/test/${stamp}`, versionHash: "test", kinds: [], sourceChecksum: "test", sourceWidth: 1, sourceHeight: 1, masterWidth: 1, masterHeight: 1, masterBytes: 1, processingVersion: "test" } });
    const images = (await db.productImage.findMany({ where: { productId: id }, select: { id: true, altText: true } })).map((i) => ({ id: i.id, altText: i.altText }));
    const flags = async () => (await getCart(customer)).lines.map((l) => l.unavailable);

    expect(await save({ images, personalisation: { ...on, stitching: { ...stitching, necklines: ["Round"] } } })).toMatchObject({ ok: true });
    expect(await flags()).toEqual([true, true, false]);
    expect(await save({ images, personalisation: { ...on, customColourAllowed: false } })).toMatchObject({ ok: true });
    expect(await flags()).toEqual([false, false, true]);
    await db.productImage.deleteMany({ where: { productId: id } });
  });
});

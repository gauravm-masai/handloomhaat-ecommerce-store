// Publishing and withdrawing against the development database: one fictional product and
// a fictional shopper. The product is public only while the test runs, then removed.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { addLine, getCart } from "@/modules/cart/service";
import { setPublished } from "@/modules/catalog/staff/publish";
import { termsInUse } from "@/modules/content/nav";
import { getCatalogue } from "@/modules/storefront/catalogue";
import { getProduct } from "@/modules/storefront/product";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `staffpub${stamp}`;
const code = `TEST-PUB-${stamp}`;
const slug = code.toLowerCase();
// Values no other product has, so their menu entries are this test's to remove.
const weave = `Test weave ${stamp}`;
const state = `Test state ${stamp}`;
const fabric = `Test fabric ${stamp}`;
let catalog = "";
let marketing = "";
let id = "";
let customer = "";

async function actor(who: string, roleCode: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: who, email: `${who}.${marker}@staff-test.invalid` }, select: { id: true } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  return user.id;
}
const product = () => db.product.findUniqueOrThrow({ where: { id }, select: { status: true, version: true, publishedAt: true } });
const set = async (publish: boolean, by = catalog) => setPublished(by, id, (await product()).version, publish);
const inStore = async () => (await getCatalogue()).filter((e) => e.card.id === id).length;

beforeAll(async () => {
  await seedRoles(db);
  catalog = await actor("catalog", ROLE_CODES.catalog);
  marketing = await actor("marketing", ROLE_CODES.marketing);
  id = (await db.product.create({ data: { code, slug, name: `Publish test piece ${stamp}` }, select: { id: true } })).id;
  customer = (await db.customer.create({ data: { email: `bag.${marker}@shop-test.invalid`, name: "Bag Test", birthDate: new Date("1990-01-01") }, select: { id: true } })).id;
});

afterAll(async () => {
  if (customer) {
    await db.cartLine.deleteMany({ where: { customerId: customer } });
    await db.customer.delete({ where: { id: customer } });
  }
  if (id) {
    await db.productImage.deleteMany({ where: { productId: id } });
    await db.variant.deleteMany({ where: { productId: id } });
    await db.product.deleteMany({ where: { id } });
  }
  await db.taxonomyTerm.deleteMany({ where: { name: { in: [weave, state, fabric] } } });
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("publishing and withdrawal", () => {
  it("refuses an incomplete product, naming everything missing", async () => {
    const result = await set(true);
    expect(result).toMatchObject({ ok: false, problem: "blocked" });
    expect(!result.ok && result.missing).toEqual(["Category", "Weave", "Fabric", "State of origin", "Linked weaver", "Cover photo", "A priced SKU"]);
    expect((await product()).status).toBe("DRAFT");
  });

  it("publishes once, for someone who may, from the version they saw", async () => {
    const category = await db.category.findFirstOrThrow({ select: { id: true } });
    const weaver = await db.weaver.findFirstOrThrow({ select: { id: true } });
    await db.product.update({ where: { id }, data: { categoryId: category.id, weaverId: weaver.id, weave, state, fabric } });
    await db.variant.create({ data: { productId: id, sku: code, pricePaise: 500_000n } });
    await db.productImage.create({ data: { productId: id, identifier: "test", role: "FRONT", position: 0, altText: "Test", baseKey: `products/test/${stamp}`, masterKey: `products/test/${stamp}`, versionHash: "test", kinds: [], sourceChecksum: "test", sourceWidth: 1, sourceHeight: 1, masterWidth: 1, masterHeight: 1, masterBytes: 1, processingVersion: "test" } });

    await expect(set(true, marketing)).rejects.toThrow();
    expect(await setPublished(catalog, id, 99, true)).toMatchObject({ ok: false, problem: "conflict" });
    expect(await inStore()).toBe(0);
    const terms = () => db.taxonomyTerm.count({ where: { name: { in: [weave, state, fabric] } } });
    expect(await terms()).toBe(0);
    expect(await set(true)).toMatchObject({ ok: true, status: "PUBLISHED" });
    // Publishing put the new weave in the menus, with no description yet.
    expect(await terms()).toBe(3);
    expect((await termsInUse("WEAVE")).find((t) => t.name === weave)).toMatchObject({ description: null, visible: true });
    expect(await set(true)).toMatchObject({ ok: false, problem: "state" });
    expect(await inStore()).toBe(1);
    expect((await getProduct(slug))?.variants).toMatchObject([{ pricePaise: 500_000 }]);
  });

  it("withdrawal hides it and blocks the bag; republishing brings it back once", async () => {
    const first = (await product()).publishedAt;
    expect(await addLine(customer, { slug, sku: code, stitching: null, customColour: null, quantity: 1 })).toEqual({ ok: true });

    expect(await set(false)).toMatchObject({ ok: true, status: "UNPUBLISHED" });
    expect(await set(false)).toMatchObject({ ok: false, problem: "state" });
    expect(await inStore()).toBe(0);
    expect(await getProduct(slug)).toBeNull();
    expect(await addLine(customer, { slug, sku: code, stitching: null, customColour: null, quantity: 1 })).toEqual({ ok: false, reason: "unavailable" });
    expect(await getCart(customer)).toMatchObject({ blocked: true, subtotalPaise: 0, lines: [{ unavailable: true }] });

    await db.variant.updateMany({ where: { productId: id }, data: { pricePaise: 600_000n } });
    expect(await set(true)).toMatchObject({ ok: true });
    expect(await inStore()).toBe(1);
    expect((await product()).publishedAt).toEqual(first);
    expect(await getCart(customer)).toMatchObject({ blocked: false, subtotalPaise: 600_000 });
    const trail = await db.auditLog.findMany({ where: { target: `product:${id}` }, select: { action: true } });
    expect(trail.map((t) => t.action).sort()).toEqual(["product.publish", "product.publish", "product.withdraw"]);
  });
});

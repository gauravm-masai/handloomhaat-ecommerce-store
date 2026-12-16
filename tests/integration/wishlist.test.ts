// The wishlist's saving and moving rules, against the development database. It
// makes its own shoppers and removes them (and what they saved) afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { MAX_QUANTITY } from "@/modules/cart/config";
import { addLine, getCart } from "@/modules/cart/service";
import { getSaved, getWishlist, moveToBag, moveToWishlist, removeEntry, removeProduct, restoreEntries, saveProduct, type WishlistEntry } from "@/modules/wishlist/service";

vi.mock("server-only", () => ({}));
// React's per-request cache is only available while rendering; outside it, call straight through.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const db = getDb();
const stamp = Date.now();
let anna = "";
let ben = "";
let saree: { id: string; slug: string; sku: string; stitching: Record<string, string> };

const make = async (name: string) =>
  (await db.customer.create({ data: { email: `${name}.${stamp}@wishlist-test.invalid`, name, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;

const shown = (entry: WishlistEntry) => {
  if (entry.hidden) throw new Error("entry is hidden");
  return entry;
};
const list = async (customerId: string) => (await getWishlist(customerId)).map(shown);

beforeAll(async () => {
  [anna, ben] = await Promise.all([make("anna"), make("ben")]);
  const product = await db.product.findFirstOrThrow({
    where: { status: "PUBLISHED", memberOnly: false, stitchingAllowed: true, variants: { some: { active: true, size: "" } } },
    include: { variants: { where: { active: true, size: "" }, take: 1 } },
  });
  const options = (product.stitchingOptions ?? {}) as Record<string, string[]>;
  saree = {
    id: product.id,
    slug: product.slug,
    sku: product.variants[0].sku,
    stitching: Object.fromEntries(["designs", "necklines", "sleeves", "linings"].filter((k) => options[k]?.length).map((k) => [k, options[k][0]])),
  };
});

afterAll(async () => {
  const where = { customerId: { in: [anna, ben] } };
  await db.wishlistItem.deleteMany({ where });
  await db.cartLine.deleteMany({ where });
  await db.customer.deleteMany({ where: { id: { in: [anna, ben] } } });
  await db.$disconnect();
});

const stitched = () => ({ slug: saree.slug, sku: saree.sku, stitching: saree.stitching, customColour: null, quantity: 2 });

describe("the wishlist", () => {
  it("saves a product once, for its owner only", async () => {
    expect(await saveProduct(anna, saree.id)).toBe(true);
    expect(await saveProduct(anna, saree.id)).toBe(true);
    expect(await getSaved(anna)).toEqual({ productIds: [saree.id], count: 1 });
    expect(await getWishlist(ben)).toEqual([]);

    const [entry] = await list(anna);
    expect(await removeEntry(ben, entry.id)).toBeNull();
    expect(await moveToBag(ben, { id: entry.id, sku: saree.sku, expectedPaise: entry.unitPaise })).toEqual({ ok: false, reason: "not_found" });
    expect(await removeProduct(ben, saree.id)).toEqual([]);
    expect((await getSaved(anna)).count).toBe(1);
  });

  it("refuses a product that does not exist", async () => {
    expect(await saveProduct(anna, "00000000-0000-4000-8000-000000000000")).toBe(false);
  });

  it("restores a removed entry where it was", async () => {
    const before = await list(anna);
    const removed = await removeEntry(anna, before[0].id);
    expect((await getSaved(anna)).count).toBe(0);
    expect(await restoreEntries(anna, removed ? [removed] : [])).toBe(true);
    const after = await list(anna);
    expect(after.map((e) => [e.productId, e.unitPaise])).toEqual(before.map((e) => [e.productId, e.unitPaise]));
  });

  it("asks again when the price is not the one the shopper saw, and changes nothing", async () => {
    const [entry] = await list(anna);
    expect(await moveToBag(anna, { id: entry.id, sku: saree.sku, expectedPaise: entry.unitPaise - 100 })).toEqual({ ok: false, reason: "price", unitPaise: entry.unitPaise });
    expect((await getSaved(anna)).count).toBe(1);
    expect((await getCart(anna)).lines).toHaveLength(0);
  });

  it("moves to the bag once, even when asked twice at the same time", async () => {
    const [entry] = await list(anna);
    const input = { id: entry.id, sku: saree.sku, expectedPaise: entry.unitPaise };
    const results = await Promise.all([moveToBag(anna, input), moveToBag(anna, input)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await getCart(anna)).units).toBe(1);
    expect((await getSaved(anna)).count).toBe(0);
  });

  it("keeps the stitching choices and quantity from the bag to the wishlist and back", async () => {
    expect(await addLine(anna, stitched())).toEqual({ ok: true });
    const line = (await getCart(anna)).lines.find((l) => l.madeToOrder)!;
    expect(await moveToWishlist(ben, line.id)).toEqual({ ok: false, reason: "not_found" });
    expect(await moveToWishlist(anna, line.id)).toEqual({ ok: true });
    expect((await getCart(anna)).lines.some((l) => l.id === line.id)).toBe(false);

    const [entry] = await list(anna);
    expect(entry).toMatchObject({ quantity: 2, unitPaise: line.unitPaise, stitching: line.stitching, unavailable: false });
    expect(entry.choices).toHaveLength(1);

    expect(await moveToBag(anna, { id: entry.id, sku: null, expectedPaise: entry.unitPaise })).toEqual({ ok: true });
    const back = (await getCart(anna)).lines.find((l) => l.madeToOrder)!;
    expect(back).toMatchObject({ quantity: 2, stitching: line.stitching, totalPaise: line.totalPaise });
  });

  it("leaves both lists alone when the bag cannot take the quantity", async () => {
    const plain = { slug: saree.slug, sku: saree.sku, stitching: null, customColour: null, quantity: MAX_QUANTITY - 1 };
    await addLine(ben, plain);
    await saveProduct(ben, saree.id);
    await db.wishlistItem.updateMany({ where: { customerId: ben }, data: { quantity: 2 } });
    const [entry] = await list(ben);
    expect(await moveToBag(ben, { id: entry.id, sku: saree.sku, expectedPaise: entry.unitPaise })).toEqual({ ok: false, reason: "limit" });
    expect((await getSaved(ben)).count).toBe(1);
    expect((await getCart(ben)).units).toBe(MAX_QUANTITY - 1);
  });

  it("removes the saved entry when it is added from the product page", async () => {
    const [entry] = await list(ben);
    await addLine(ben, { slug: saree.slug, sku: saree.sku, stitching: saree.stitching, customColour: null, quantity: 1, wishlistItemId: entry.id });
    expect((await getSaved(ben)).count).toBe(0);
  });
});

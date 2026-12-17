// The bag's saving rules, against the development database. It makes its own
// shoppers and removes them (and their lines) afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { MAX_QUANTITY } from "@/modules/cart/config";
import { moveToWishlist } from "@/modules/wishlist/service";
import { editBagLine, saveStudioLine } from "@/modules/cart/studio";
import { acceptPrices, addLine, getBagCount, getCart, removeLine, restoreLine, setQuantity } from "@/modules/cart/service";

vi.mock("server-only", () => ({}));
// React's per-request cache is only available while rendering; outside it, call straight through.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const db = getDb();
const stamp = Date.now();
let anna = "";
let ben = "";
let saree: { slug: string; sku: string; basePaise: number; stitching: Record<string, string> | null };

const make = async (name: string) =>
  (await db.customer.create({ data: { email: `${name}.${stamp}@cart-test.invalid`, name, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;

beforeAll(async () => {
  [anna, ben] = await Promise.all([make("anna"), make("ben")]);
  const product = await db.product.findFirstOrThrow({
    where: { status: "PUBLISHED", memberOnly: false, stitchingAllowed: true, variants: { some: { active: true, size: "" } } },
    include: { variants: { where: { active: true, size: "" }, take: 1 } },
  });
  const options = product.stitchingOptions as Record<string, string[]> | null;
  saree = {
    slug: product.slug,
    sku: product.variants[0].sku,
    basePaise: Number(product.variants[0].pricePaise),
    stitching: options
      ? Object.fromEntries(["designs", "necklines", "sleeves", "linings"].filter((k) => options[k]?.length).map((k) => [k, options[k][0]]))
      : null,
  };
});

afterAll(async () => {
  await db.cartLine.deleteMany({ where: { customerId: { in: [anna, ben] } } });
  await db.customer.deleteMany({ where: { id: { in: [anna, ben] } } });
  await db.$disconnect();
});

const plain = () => ({ slug: saree.slug, sku: saree.sku, stitching: null, customColour: null, quantity: 1 });

describe("the bag", () => {
  it("saves a line, merges the same choices and keeps different choices apart", async () => {
    expect(await addLine(anna, plain())).toEqual({ ok: true });
    expect(await addLine(anna, plain())).toEqual({ ok: true });
    expect(await addLine(anna, { ...plain(), stitching: saree.stitching ?? {} })).toEqual({ ok: true });

    const cart = await getCart(anna);
    expect(cart.lines).toHaveLength(2);
    expect(cart.units).toBe(3);
    expect(await getBagCount(anna)).toBe(3);
    const bare = cart.lines.find((l) => !l.stitching && l.quantity === 2);
    expect(bare?.unitPaise).toBe(saree.basePaise);
    expect(bare?.totalPaise).toBe(2 * saree.basePaise);
    const blouse = cart.lines.find((l) => l.madeToOrder);
    expect(blouse && blouse.unitPaise).toBeGreaterThanOrEqual(saree.basePaise + 79_900);
    expect(cart.subtotalPaise).toBe(cart.lines.reduce((sum, l) => sum + l.totalPaise, 0));
  });

  it("refuses options the product does not offer, and unknown products", async () => {
    expect(await addLine(anna, { ...plain(), customColour: "Not a real shade" })).toEqual({ ok: false, reason: "invalid" });
    expect(await addLine(anna, { ...plain(), stitching: { designs: "Invented design" } })).toMatchObject({ ok: false });
    expect(await addLine(anna, { ...plain(), sku: "NO-SUCH-SKU" })).toEqual({ ok: false, reason: "unavailable" });
  });

  it("changes a quantity within the limit and refuses beyond it", async () => {
    const [line] = (await getCart(anna)).lines;
    expect(await setQuantity(anna, line.id, 4)).toEqual({ ok: true });
    expect(await setQuantity(anna, line.id, 0)).toEqual({ ok: false, reason: "limit" });
    expect(await setQuantity(anna, line.id, MAX_QUANTITY + 1)).toEqual({ ok: false, reason: "limit" });
    expect(await addLine(anna, { ...plain(), quantity: MAX_QUANTITY })).toEqual({ ok: false, reason: "limit" });
  });

  it("never lets one shopper see or change another's lines", async () => {
    const [line] = (await getCart(anna)).lines;
    expect((await getCart(ben)).lines).toHaveLength(0);
    expect(await setQuantity(ben, line.id, 2)).toEqual({ ok: false, reason: "not_found" });
    expect(await removeLine(ben, line.id)).toEqual({ ok: false, reason: "not_found" });
    expect((await getCart(anna)).lines.some((l) => l.id === line.id)).toBe(true);
  });

  it("moves the bag's version on for every change", async () => {
    const before = (await db.customer.findUniqueOrThrow({ where: { id: anna } })).cartVersion;
    const [line] = (await getCart(anna)).lines;
    await removeLine(anna, line.id);
    const after = (await db.customer.findUniqueOrThrow({ where: { id: anna } })).cartVersion;
    expect(after).toBe(before + 1n);
  });

  it("marks a withdrawn product unavailable and leaves it out of the total", async () => {
    await addLine(ben, plain());
    const variant = await db.variant.findUniqueOrThrow({ where: { sku: saree.sku } });
    await db.variant.update({ where: { id: variant.id }, data: { active: false } });
    try {
      const cart = await getCart(ben);
      expect(cart.lines[0].unavailable).toBe(true);
      expect(cart.blocked).toBe(true);
      expect(cart.subtotalPaise).toBe(0);
    } finally {
      await db.variant.update({ where: { id: variant.id }, data: { active: true } });
    }
  });

  it("flags a price that changed after the line was added", async () => {
    const variant = await db.variant.findUniqueOrThrow({ where: { sku: saree.sku } });
    await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise + 100_000n } });
    try {
      const line = (await getCart(ben)).lines[0];
      expect(line.priceChange).toEqual({ wasPaise: saree.basePaise, nowPaise: saree.basePaise + 100_000 });
      expect(line.unitPaise).toBe(saree.basePaise + 100_000);
    } finally {
      await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise } });
    }
  });
  it("puts a removed line back with Undo, and lets nobody restore into another's bag", async () => {
    const carl = await make("carl");
    try {
      await addLine(carl, { ...plain(), quantity: 2 });
      const line = (await getCart(carl)).lines[0];
      expect(await removeLine(carl, line.id)).toEqual({ ok: true });
      expect((await getCart(carl)).lines).toHaveLength(0);
      expect(await restoreLine(carl, line.snapshot, false)).toEqual({ ok: true });
      const back = (await getCart(carl)).lines[0];
      expect(back.quantity).toBe(2);
      expect(back.snapshot.configKey).toBe(line.snapshot.configKey);
      // Restoring twice cannot go past the limit.
      expect(await restoreLine(carl, { ...line.snapshot, quantity: MAX_QUANTITY }, false)).toEqual({ ok: false, reason: "limit" });
    } finally {
      await db.cartLine.deleteMany({ where: { customerId: carl } });
      await db.customer.delete({ where: { id: carl } });
    }
  });

  it("asks for a review when a price moves and clears it once the new prices are accepted", async () => {
    const dana = await make("dana");
    const variant = await db.variant.findUniqueOrThrow({ where: { sku: saree.sku } });
    try {
      await addLine(dana, plain());
      expect((await getCart(dana)).needsReview).toBe(false);
      await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise + 100_000n } });
      const changed = await getCart(dana);
      expect(changed.needsReview).toBe(true);
      expect(changed.productsPaise).toBe(saree.basePaise + 100_000);
      expect(await acceptPrices(dana)).toEqual({ ok: true });
      const after = await getCart(dana);
      expect(after.needsReview).toBe(false);
      expect(after.lines[0].priceChange).toBeNull();
    } finally {
      await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise } });
      await db.cartLine.deleteMany({ where: { customerId: dana } });
      await db.customer.delete({ where: { id: dana } });
    }
  });

  it("splits the subtotal into products and stitching for the summary", async () => {
    const eve = await make("eve");
    try {
      await addLine(eve, { ...plain(), stitching: saree.stitching ?? {} });
      const cart = await getCart(eve);
      expect(cart.productsPaise).toBe(saree.basePaise);
      expect(cart.stitchingPaise).toBeGreaterThanOrEqual(79_900);
      expect(cart.productsPaise + cart.stitchingPaise + cart.customColourPaise).toBe(cart.subtotalPaise);
    } finally {
      await db.cartLine.deleteMany({ where: { customerId: eve } });
      await db.customer.delete({ where: { id: eve } });
    }
  });
  it("undoes Save for later: the line returns and the saved entry goes", async () => {
    const finn = await make("finn");
    try {
      await addLine(finn, plain());
      const line = (await getCart(finn)).lines[0];
      expect(await moveToWishlist(finn, line.id)).toEqual({ ok: true });
      expect(await db.wishlistItem.count({ where: { customerId: finn } })).toBe(1);
      expect(await restoreLine(finn, line.snapshot, true)).toEqual({ ok: true });
      expect((await getCart(finn)).units).toBe(1);
      expect(await db.wishlistItem.count({ where: { customerId: finn } })).toBe(0);
    } finally {
      await db.cartLine.deleteMany({ where: { customerId: finn } });
      await db.wishlistItem.deleteMany({ where: { customerId: finn } });
      await db.customer.delete({ where: { id: finn } });
    }
  });
  it("refuses a change made from an old screen, and a repeated press does nothing twice", async () => {
    const gus = await make("gus");
    try {
      await addLine(gus, { ...plain(), quantity: 2 });
      const before = await getCart(gus);
      const line = before.lines[0];
      expect(await setQuantity(gus, line.id, 3, before.version)).toEqual({ ok: true });
      // The same press sent again (a double click, or a second tab) carries the old version.
      expect(await setQuantity(gus, line.id, 4, before.version)).toEqual({ ok: false, reason: "stale" });
      expect(await removeLine(gus, line.id, before.version)).toEqual({ ok: false, reason: "stale" });
      const after = await getCart(gus);
      expect(after.units).toBe(3);
      expect(after.version).toBeGreaterThan(before.version);
      expect(await removeLine(gus, line.id, after.version)).toEqual({ ok: true });
    } finally {
      await db.cartLine.deleteMany({ where: { customerId: gus } });
      await db.customer.delete({ where: { id: gus } });
    }
  });

  it("edits a line's blouse choices from the bag, keeping its measurements, and refuses a stale edit", async () => {
    const hana = await make("hana");
    try {
      const measures = { bust: "36", underbust: "32", waist: "30", shoulder: "14", armhole: "17", sleeveLength: "12", upperArm: "11", frontNeckDepth: "6", backNeckDepth: "7", blouseLength: "15" };
      const made = await saveStudioLine(hana, { slug: saree.slug, sku: saree.sku, stitching: saree.stitching ?? {}, customColour: null, measurements: measures, profileId: null, saveAs: null, note: "keep" });
      expect(made.ok).toBe(true);
      const cart = await getCart(hana);
      const line = cart.lines[0];
      expect(line.edit?.hasMeasurements).toBe(true);

      // Turning stitching off drops its fee and measurements.
      const off = await editBagLine(hana, { lineId: line.id, stitching: null, customColour: null, expectedVersion: cart.version });
      expect(off.ok).toBe(true);
      const plainNow = (await getCart(hana)).lines[0];
      expect(plainNow.stitchingPaise).toBe(0);
      expect(plainNow.edit?.hasMeasurements).toBe(false);

      // Switching it on again needs measurements the line no longer has.
      const fresh = await getCart(hana);
      expect(await editBagLine(hana, { lineId: plainNow.id, stitching: saree.stitching ?? {}, customColour: null, expectedVersion: fresh.version })).toMatchObject({ ok: false, reason: "measurements" });
      // An edit from an old screen is refused.
      expect(await editBagLine(hana, { lineId: plainNow.id, stitching: null, customColour: null, expectedVersion: cart.version })).toMatchObject({ ok: false, reason: "stale" });
      // Another shopper's line looks missing.
      expect(await editBagLine(anna, { lineId: plainNow.id, stitching: null, customColour: null, expectedVersion: 0 })).toMatchObject({ ok: false, reason: "not_found" });
    } finally {
      await db.cartLine.deleteMany({ where: { customerId: hana } });
      await db.measurementProfile.deleteMany({ where: { customerId: hana } });
      await db.customer.delete({ where: { id: hana } });
    }
  });
});

// Crediting products to makers against the development database, with a real purchase
// in between. All of it is fictional and removed afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { makeMaker, makePiece, purgeCatalogue } from "../support/catalogue";
import { purgeShopper } from "../support/db";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { listMakerChoices, listProductLinks, setProductMaker } from "@/modules/artisans/links";
import { addLine } from "@/modules/cart/service";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { getTracking } from "@/modules/orders/service";
import { getProduct } from "@/modules/storefront/product";
import { getWeaver } from "@/modules/storefront/weaver";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const db = getDb();
const marker = `links${Date.now()}`;
const actors: Record<string, string> = {};
let shopper = "";
let first: Awaited<ReturnType<typeof makeMaker>>;
let second: Awaited<ReturnType<typeof makeMaker>>;
let live: Awaited<ReturnType<typeof makePiece>>;
let draft: Awaited<ReturnType<typeof makePiece>>;

async function actor(name: string, roleCode: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid`, roles: { create: { roleId: role.id } } }, select: { id: true } });
  actors[name] = user.id;
}
const row = async (id: string) => (await listProductLinks(actors.manager, { q: marker })).rows.find((r) => r.id === id)!;

beforeAll(async () => {
  await seedRoles(db);
  await actor("manager", ROLE_CODES.artisanManager);
  await actor("catalog", ROLE_CODES.catalog);
  first = await makeMaker(db, marker, "first");
  second = await makeMaker(db, marker, "second");
  live = await makePiece(db, marker, "live", "PUBLISHED", first.id);
  draft = await makePiece(db, marker, "draft", "DRAFT", null);
  const media = await db.mediaAsset.create({ data: { objectKey: `tests/${marker}.jpg`, altText: "Test", width: 10, height: 10 } });
  // Paused, so it never shows on the homepage.
  await db.heroSlide.create({
    data: { code: marker, story: "CONNECT", mediaId: media.id, productId: live.id, weaverId: first.id, headline: "Test", body: "Test", primaryLabel: "Meet", primaryKind: "WEAVER", paused: true },
  });
  shopper = (await db.customer.create({ data: { email: `${marker}@checkout-test.invalid`, name: "Asha", birthDate: new Date("1990-01-01") }, select: { id: true } })).id;
});

afterAll(async () => {
  await purgeShopper(db, shopper);
  await db.customer.deleteMany({ where: { id: shopper } });
  await purgeCatalogue(db, marker);
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("product links", () => {
  it("are the Artisan & Weaver Manager's alone", async () => {
    await expect(listProductLinks(actors.catalog, {})).rejects.toThrow(AccessDenied);
    await expect(listMakerChoices(actors.catalog)).rejects.toThrow(AccessDenied);
    await expect(setProductMaker(actors.catalog, live.id, 1, second.id)).rejects.toThrow(AccessDenied);
  });

  it("finds by maker and filters unlinked and status", async () => {
    expect((await listProductLinks(actors.manager, { q: `first ${marker}` })).rows.map((r) => r.id)).toEqual([live.id]);
    expect((await listProductLinks(actors.manager, { q: marker, link: "unlinked" })).rows.map((r) => r.id)).toEqual([draft.id]);
    expect((await listProductLinks(actors.manager, { q: marker, status: "PUBLISHED" })).rows.map((r) => r.id)).toEqual([live.id]);
  });

  it("links an unassigned draft once, and refuses an unknown maker", async () => {
    expect(await setProductMaker(actors.manager, draft.id, draft.version, "00000000-0000-4000-8000-000000000000")).toEqual({ ok: false, problem: "maker" });
    expect(await setProductMaker(actors.manager, draft.id, draft.version, first.id)).toEqual({ ok: true });
    // The same choice sent again changes nothing.
    expect(await setProductMaker(actors.manager, draft.id, draft.version, first.id)).toEqual({ ok: true });
    expect(await row(draft.id)).toMatchObject({ version: draft.version + 1, maker: { id: first.id } });
    expect(await db.auditLog.count({ where: { target: `product:${draft.id}` } })).toBe(1);
  });

  it("corrects a live credit everywhere, keeps what was bought and refuses a stale change", async () => {
    await addLine(shopper, { slug: live.slug, sku: live.code, stitching: null, customColour: null, quantity: 1 });
    const review = await reviewCheckout(shopper, {
      addressId: null,
      address: { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" },
      saveAddress: false,
      billing: null,
      gift: { wrap: false, message: "", hidePrices: false },
      measurements: {},
    });
    if (!review.ok) throw new Error(`review failed: ${JSON.stringify(review)}`);
    const attempt = await db.checkoutAttempt.findFirstOrThrow({ where: { customerId: shopper, status: "OPEN" } });
    const bought = await confirmCheckout(shopper, { attemptId: attempt.id, reference: `ref-${marker}`, method: "UPI", outcome: "SUCCESS" });
    if (bought.kind !== "confirmed") throw new Error(`not confirmed: ${JSON.stringify(bought)}`);

    expect(await setProductMaker(actors.manager, live.id, live.version, second.id)).toEqual({ ok: true });
    expect(await setProductMaker(actors.manager, live.id, live.version, first.id)).toEqual({ ok: false, problem: "conflict" });

    expect((await getProduct(live.slug))?.maker?.name).toBe(second.name);
    expect((await getWeaver(second.slug))?.products.map((p) => p.id)).toContain(live.id);
    expect((await getWeaver(first.slug))?.products.map((p) => p.id)).not.toContain(live.id);
    expect((await db.heroSlide.findUniqueOrThrow({ where: { code: marker } })).weaverId).toBe(second.id);

    await db.product.update({ where: { id: live.id }, data: { status: "UNPUBLISHED", technique: "Changed later" } });
    expect(await getProduct(live.slug)).toBeNull();
    const line = (await getTracking(shopper, bought.orderId))!.lines[0];
    expect(line.weaverName).toBe(first.name);
    expect(Object.fromEntries(line.passport)).toMatchObject({ weaver: first.name, technique: "Tie and dye", product: live.code });
    expect((await db.orderItem.findFirstOrThrow({ where: { orderId: bought.orderId } })).weaverId).toBe(first.id);
  });
});

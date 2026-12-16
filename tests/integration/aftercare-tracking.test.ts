// Tracking and cancellation against the development database: a mixed order
// (one ready saree, one stitched), the packing wait, a cancel that races
// packing, repeats, and who may read or cancel what. Time is passed in, so the
// minutes are exact and nothing sleeps. It makes its own shoppers and removes them.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { addLine, getCart } from "@/modules/cart/service";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { advanceDueWork, advanceOrder, markJobReady } from "@/modules/fulfilment/service";
import { getTracking, listOrders } from "@/modules/orders/service";
import { cancelLines } from "@/modules/returns/cancel";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

// The development database is remote, so each step takes a moment.
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const MIN = 60_000;
let asha = "";
let ben = "";
let stitchable: { slug: string; sku: string; stitching: Record<string, string> };
let plain: { slug: string; sku: string };

const address = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
const measures = { bust: "36", underbust: "32", waist: "30", shoulder: "14", armhole: "16", sleeveLength: "10", upperArm: "12", frontNeckDepth: "6", backNeckDepth: "7", blouseLength: "15.25" };
let n = 0;

async function buy(customerId: string, withStitched: boolean) {
  await addLine(customerId, { slug: plain.slug, sku: plain.sku, stitching: null, customColour: null, quantity: 1 });
  if (withStitched) await addLine(customerId, { slug: stitchable.slug, sku: stitchable.sku, stitching: stitchable.stitching, customColour: null, quantity: 1 });
  const stitchedLine = (await getCart(customerId)).lines.find((l) => l.stitching)?.id;
  const review = await reviewCheckout(customerId, {
    addressId: null, address, saveAddress: false, billing: null,
    gift: { wrap: false, message: "", hidePrices: false },
    measurements: stitchedLine ? { [stitchedLine]: measures } : {},
  });
  if (!review.ok) throw new Error(`review failed ${JSON.stringify(review)}`);
  const done = await confirmCheckout(customerId, { attemptId: review.attemptId, reference: `aftercare-${stamp}-${++n}`, method: "UPI", outcome: "SUCCESS" });
  if (done.kind !== "confirmed") throw new Error("not confirmed");
  return done.orderId;
}

const make = async (name: string) =>
  (await db.customer.create({ data: { email: `${name}.${stamp}@aftercare-test.invalid`, name, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;

// Its own small catalogue, so the test needs neither the imported catalogue nor leaves anything in it.
let weaverId = "";
let categoryId = "";
const productIds: string[] = [];
const options = { designs: ["Princess cut"], necklines: ["Round"], sleeves: ["Elbow"], linings: ["Cotton"] };

beforeAll(async () => {
  [asha, ben] = await Promise.all([make("asha"), make("ben")]);
  weaverId = (await db.weaver.create({ data: { code: `AT-${stamp}`, slug: `aftercare-test-${stamp}`, name: "Test Weaver", location: "Test", state: "Tamil Nadu", specialities: [], story: "Fictional test weaver." }, select: { id: true } })).id;
  categoryId = (await db.category.create({ data: { slug: `aftercare-test-${stamp}`, name: "Aftercare test" }, select: { id: true } })).id;
  const product = async (tag: string, stitchingAllowed: boolean) => {
    const p = await db.product.create({
      data: {
        code: `AT-${tag}-${stamp}`, slug: `aftercare-${tag}-${stamp}`, name: `Aftercare ${tag} saree`, status: "PUBLISHED", publishedAt: new Date(), weaverId, categoryId,
        weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", stitchingAllowed, stitchingOptions: stitchingAllowed ? options : undefined,
        variants: { create: { sku: `AT-${tag}-${stamp}-SKU`, pricePaise: 1_200_000n } },
      },
      select: { id: true, slug: true, variants: { select: { sku: true } } },
    });
    productIds.push(p.id);
    return { slug: p.slug, sku: p.variants[0].sku };
  };
  plain = await product("PLAIN", false);
  stitchable = { ...(await product("MADE", true)), stitching: { designs: "Princess cut", necklines: "Round", sleeves: "Elbow", linings: "Cotton" } };
});

afterAll(async () => {
  await purgeShopper(db, asha);
  await purgeShopper(db, ben);
  await db.customer.deleteMany({ where: { id: { in: [asha, ben] } } });
  await db.variant.deleteMany({ where: { productId: { in: productIds } } });
  await db.product.deleteMany({ where: { id: { in: productIds } } });
  await db.weaver.deleteMany({ where: { id: weaverId } });
  await db.category.deleteMany({ where: { id: categoryId } });
  await db.$disconnect();
});

describe("a mixed order", () => {
  let orderId = "";
  let readyLine = "";
  let madeLine = "";
  let jobId = "";

  it("is Being made, with a job only for the made-to-order line and no packing time yet", async () => {
    orderId = await buy(asha, true);
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { productionJob: true } } } });
    expect(order.nextDueAt).toBeNull();
    expect(order.items.filter((i) => i.productionJob)).toHaveLength(1);
    readyLine = order.items.find((i) => !i.customised)!.id;
    madeLine = order.items.find((i) => i.customised)!.id;
    jobId = order.items.find((i) => i.customised)!.productionJob!.id;

    const t = await getTracking(asha, orderId);
    expect(t?.stage).toBe("BEING_MADE");
    expect(t?.steps).toContain("BEING_MADE");
    expect(t?.lines.find((l) => l.id === readyLine)?.cancelBlock).toBeNull();
    expect(t?.lines.find((l) => l.id === madeLine)?.cancelBlock).toBe("CUSTOMISED");
    expect(t?.lines.find((l) => l.id === madeLine)?.measurements).toHaveLength(10);
    expect(t?.canCancelAll).toBe(false);
  });

  it("never lets another shopper read or cancel it", async () => {
    expect(await getTracking(ben, orderId)).toBeNull();
    expect(await cancelLines(ben, { orderId, itemIds: [readyLine] })).toEqual({ kind: "not_found" });
    expect(await getTracking(asha, "not-an-id")).toBeNull();
    expect(await cancelLines(asha, { orderId, itemIds: ["nope"] })).toEqual({ kind: "invalid" });
    // A line ID from another order is not found either.
    const other = await buy(ben, false);
    const foreign = (await db.orderItem.findFirstOrThrow({ where: { orderId: other } })).id;
    expect(await cancelLines(asha, { orderId, itemIds: [foreign] })).toEqual({ kind: "not_found" });
    expect((await listOrders(asha)).map((o) => o.id)).toEqual([orderId]);
  });

  it("refuses a made-to-order line, however it is asked for", async () => {
    expect(await cancelLines(asha, { orderId, itemIds: [madeLine] })).toEqual({ kind: "unavailable", reason: "CUSTOMISED" });
    expect(await cancelLines(asha, { orderId, itemIds: [madeLine, readyLine] })).toEqual({ kind: "unavailable", reason: "CUSTOMISED" });
    expect(await db.refundRequest.count({ where: { orderId } })).toBe(0);
  });

  it("cancels the ready line once, leaves the other, and raises one refund request", async () => {
    const paid = Number((await db.orderItem.findUniqueOrThrow({ where: { id: readyLine } })).paidPaise);
    const first = await cancelLines(asha, { orderId, itemIds: [readyLine] });
    expect(first).toEqual({ kind: "cancelled", refundPaise: paid, lines: 1, repeat: false });
    // A retry, from a second tab or a double click, finds the same request.
    expect(await cancelLines(asha, { orderId, itemIds: [readyLine] })).toEqual({ kind: "cancelled", refundPaise: paid, lines: 1, repeat: true });
    expect(await db.refundRequest.count({ where: { orderId } })).toBe(1);
    expect(await db.orderEvent.count({ where: { orderId, type: "ITEM_CANCELLED" } })).toBe(1);
    expect(await db.mailMessage.count({ where: { recipient: { startsWith: "asha." }, template: "cancellation" } })).toBe(1);

    const refund = await db.refundRequest.findFirstOrThrow({ where: { orderId }, include: { lines: true } });
    expect(refund.status).toBe("PENDING_REVIEW");
    expect(Number(refund.amountPaise)).toBe(paid);
    expect(refund.lines).toHaveLength(1);

    const t = await getTracking(asha, orderId);
    expect(t?.stage).toBe("BEING_MADE");
    expect(t?.lines.find((l) => l.id === readyLine)).toMatchObject({ cancelled: true, refund: { status: "PENDING_REVIEW", amountPaise: paid } });
    expect(t?.lines.find((l) => l.id === madeLine)?.cancelled).toBe(false);
    // Cancelling a cancelled line is refused, not repeated.
    expect(await cancelLines(asha, { orderId, itemIds: [readyLine, madeLine] })).toMatchObject({ kind: "unavailable" });
  });

  it("starts packing ten minutes after the made piece is ready, and a repeat cannot push it back", async () => {
    const ready = new Date("2026-12-16T10:00:00Z");
    expect(await markJobReady(jobId, { kind: "STAFF", id: null }, ready)).toEqual({ ok: true, started: true });
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).nextDueAt?.toISOString()).toBe("2026-12-16T10:10:00.000Z");
    expect(await markJobReady(jobId, { kind: "STAFF", id: null }, new Date(ready.getTime() + 5 * MIN))).toEqual({ ok: true, started: false });
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).nextDueAt?.toISOString()).toBe("2026-12-16T10:10:00.000Z");
    expect((await getTracking(asha, orderId, new Date(ready.getTime() + 9 * MIN)))?.stage).toBe("READY");
  });

  it("walks packing, packed, shipped, delivered one minute apart, each message sent once", async () => {
    const due = new Date("2026-12-16T10:10:00Z");
    expect(await advanceOrder(orderId, new Date(due.getTime() - 1))).toBe(0);
    expect((await getTracking(asha, orderId, new Date(due.getTime() - 1)))?.stage).toBe("READY");

    expect((await getTracking(asha, orderId, due))?.stage).toBe("PACKING");
    expect((await getTracking(asha, orderId, new Date(due.getTime() + 1 * MIN)))?.stage).toBe("PACKED");
    expect((await getTracking(asha, orderId, new Date(due.getTime() + 2 * MIN)))?.stage).toBe("SHIPPED");
    // The timer was late by an hour: it catches up and dates each step from when it was due. Two at once add nothing.
    const late = new Date(due.getTime() + 60 * MIN);
    await Promise.all([advanceOrder(orderId, late), advanceOrder(orderId, late), advanceDueWork(late)]);
    const t = await getTracking(asha, orderId, late);
    expect(t?.stage).toBe("DELIVERED");
    expect(t?.deliveredLabel).toBeTruthy();
    expect(t?.isFinished).toBe(true);

    const events = await db.orderEvent.findMany({ where: { orderId, type: { in: ["PACKING_STARTED", "PACKED", "SHIPPED", "DELIVERED"] } }, orderBy: { occurredAt: "asc" } });
    expect(events.map((e) => e.type)).toEqual(["PACKING_STARTED", "PACKED", "SHIPPED", "DELIVERED"]);
    expect(events.map((e) => e.occurredAt.toISOString())).toEqual(["2026-12-16T10:10:00.000Z", "2026-12-16T10:11:00.000Z", "2026-12-16T10:12:00.000Z", "2026-12-16T10:13:00.000Z"]);
    // The made-to-order flow was started by the AI Customer Support Agent.
    expect(events[0].actorKind).toBe("AI_AGENT");
    for (const label of ["packed", "shipped", "delivered"]) {
      expect(await db.mailMessage.count({ where: { eventKey: `order-${label}:${orderId}` } })).toBe(1);
    }
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).nextDueAt).toBeNull();
  });
});

describe("an order of ready pieces", () => {
  it("is packed after the wait, and a cancel that arrives after packing is due is refused", async () => {
    const orderId = await buy(ben, false);
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    expect(order.nextDueAt!.getTime() - order.confirmedAt.getTime()).toBe(10 * MIN);
    expect(order.items.every((i) => !i.customised)).toBe(true);

    // The timer is late, but the rule still holds: packing time has passed, so Packing wins.
    const after = new Date(order.nextDueAt!.getTime() + 1);
    expect(await cancelLines(ben, { orderId, itemIds: [order.items[0].id] }, after)).toEqual({ kind: "unavailable", reason: "PACKING" });
    expect(await db.orderEvent.count({ where: { orderId, type: "PACKING_STARTED" } })).toBe(1);
    expect(await db.refundRequest.count({ where: { orderId } })).toBe(0);
  });

  it("is Cancelled, and never ships, when its only line is cancelled in time", async () => {
    const orderId = await buy(ben, false);
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    const before = new Date(order.confirmedAt.getTime() + 5 * MIN);
    expect(await cancelLines(ben, { orderId, itemIds: [order.items[0].id] }, before)).toMatchObject({ kind: "cancelled", repeat: false });
    const after = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(after.status).toBe("CANCELLED");
    expect(after.nextDueAt).toBeNull();
    // Even a much later timer run ships nothing.
    expect(await advanceOrder(orderId, new Date(order.confirmedAt.getTime() + 60 * MIN))).toBe(0);
    expect((await getTracking(ben, orderId))?.stage).toBe("CANCELLED");
  });
});

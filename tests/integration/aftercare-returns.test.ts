// Returns and exchanges against the development database: a mixed order
// (one ready saree, one stitched), the packing wait, a cancel that races
// packing, repeats, and who may read or cancel what. Time is passed in, so the
// minutes are exact and nothing sleeps. It makes its own shoppers and removes them.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { addLine, getCart } from "@/modules/cart/service";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { advanceOrder, markJobReady } from "@/modules/fulfilment/service";
import { getTracking, listOrders } from "@/modules/orders/service";
import { advanceReturn } from "@/modules/returns/advance";
import { createReturn, getReturnLines } from "@/modules/returns/service";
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

const MINUTE = MIN;
const evidence = () => ({ objectKey: `test/${stamp}-${++n}.png`, fileName: "damage.png", mimeType: "image/png", sizeBytes: 1200 });
const ask = (orderId: string, itemId: string, over: object = {}) => ({ orderId, itemId, remedy: "REFUND", reason: "DEFECTIVE", note: "Loose thread", ...over });

/** Buys, then lets the timer deliver it: ready pieces after the wait; a made piece after it is marked ready. */
async function delivered(customerId: string, withStitched: boolean) {
  const orderId = await buy(customerId, withStitched);
  if (withStitched) {
    const job = await db.productionJob.findFirstOrThrow({ where: { orderItem: { orderId } } });
    await markJobReady(job.id, { kind: "STAFF", id: null }, new Date());
  }
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  const at = new Date(order.nextDueAt!.getTime() + 3 * MINUTE);
  await advanceOrder(orderId, at);
  const done = await db.orderEvent.findFirstOrThrow({ where: { orderId, type: "DELIVERED" } });
  return { orderId, items: order.items, deliveredAt: done.occurredAt };
}
const days = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

describe("a return", () => {
  let o: Awaited<ReturnType<typeof delivered>>;
  let itemId = "";
  let returnId = "";
  let startedAt = new Date();

  it("is refused before delivery and for another shopper", async () => {
    const early = await buy(asha, false);
    const line = (await db.orderItem.findFirstOrThrow({ where: { orderId: early } })).id;
    expect(await createReturn(asha, ask(early, line), null)).toEqual({ kind: "unavailable", reason: "NOT_DELIVERED" });
    expect(await createReturn(ben, ask(early, line), null)).toEqual({ kind: "not_found" });
    expect(await createReturn(asha, { orderId: early, itemId: "nope" }, null)).toEqual({ kind: "not_found" });
    o = await delivered(asha, false);
    itemId = o.items[0].id;
    expect(await createReturn(ben, ask(o.orderId, itemId), null)).toEqual({ kind: "not_found" });
  });

  it("includes day seven and refuses day eight", async () => {
    expect(await createReturn(asha, ask(o.orderId, itemId), null, days(o.deliveredAt, 8))).toEqual({ kind: "unavailable", reason: "WINDOW_CLOSED" });
    expect(await db.returnRequest.count({ where: { orderItemId: itemId } })).toBe(0);
  });

  it("asks for a photo for damage, and then accepts it", async () => {
    startedAt = days(o.deliveredAt, 7);
    expect(await createReturn(asha, ask(o.orderId, itemId, { reason: "DAMAGED" }), null, startedAt)).toEqual({ kind: "invalid", errors: { evidence: "required" } });
    const made = await createReturn(asha, ask(o.orderId, itemId, { reason: "DAMAGED" }), evidence(), startedAt);
    if (made.kind !== "created") throw new Error(JSON.stringify(made));
    returnId = made.returnId;
    expect(made.code).toMatch(/^RET-[0-9A-F]{6}$/);
    expect(await db.returnEvidence.count({ where: { returnRequestId: returnId } })).toBe(1);
  });

  it("opens the existing request on a second ask, and makes no second one", async () => {
    expect(await createReturn(asha, ask(o.orderId, itemId, { remedy: "EXCHANGE" }), evidence(), startedAt)).toMatchObject({ kind: "existing", returnId });
    expect(await db.returnRequest.count({ where: { orderItemId: itemId } })).toBe(1);
    expect(await db.returnEvidence.count({ where: { returnRequestId: returnId } })).toBe(1);
  });

  it("is picked up and received one minute apart, then raises one refund request for Finance", async () => {
    expect(await advanceReturn(returnId, new Date(startedAt.getTime() + 59_000))).toBe(0);
    expect(await advanceReturn(returnId, new Date(startedAt.getTime() + MINUTE))).toBe(1);
    expect((await db.returnRequest.findUniqueOrThrow({ where: { id: returnId } })).status).toBe("PICKED_UP");
    const later = new Date(startedAt.getTime() + 10 * MINUTE);
    // Two timers at once, and a repeat, still take each step and raise each request once.
    await Promise.all([advanceReturn(returnId, later), advanceReturn(returnId, later)]);
    await advanceReturn(returnId, later);
    const ret = await db.returnRequest.findUniqueOrThrow({ where: { id: returnId } });
    expect(ret.status).toBe("ACCEPTED");
    expect(ret.nextDueAt).toBeNull();
    const events = await db.orderEvent.findMany({ where: { eventKey: { startsWith: `return:${returnId}:` } }, orderBy: { occurredAt: "asc" } });
    expect(events.map((e) => e.type).sort()).toEqual(["RETURN_ACCEPTED", "RETURN_PICKED_UP", "RETURN_RECEIVED", "RETURN_REQUESTED"]);
    expect(events.find((e) => e.type === "RETURN_PICKED_UP")!.occurredAt.getTime() - startedAt.getTime()).toBe(MINUTE);
    expect(events.find((e) => e.type === "RETURN_RECEIVED")!.occurredAt.getTime() - startedAt.getTime()).toBe(2 * MINUTE);
    expect(events.find((e) => e.type === "RETURN_ACCEPTED")!.actorKind).toBe("AI_AGENT");

    const refunds = await db.refundRequest.findMany({ where: { returnRequestId: returnId }, include: { lines: true } });
    expect(refunds).toHaveLength(1);
    expect(refunds[0].status).toBe("REQUESTED");
    expect(refunds[0].amountPaise).toBe(o.items[0].paidPaise);
    expect(refunds[0].lines[0].moneyPaise).toBe(o.items[0].paidPaise);
    for (const t of ["return-picked-up", "return-received", "return-refund-requested"]) expect(await db.mailMessage.count({ where: { eventKey: `${t}:${returnId}` } })).toBe(1);
  });

  it("is shown on the returns page against the original line, with the refund state", async () => {
    const lines = await getReturnLines(asha, new Date(startedAt.getTime() + 11 * MINUTE));
    const line = lines.find((l) => l.itemId === itemId)!;
    expect(line.request).toMatchObject({ remedy: "REFUND", status: "ACCEPTED", refund: { status: "REQUESTED" } });
    expect(line.block).toBe("ACTIVE");
    expect(await getReturnLines(ben)).toEqual([]);
    expect((await getTracking(asha, o.orderId))?.lines[0].returnAction).toBe("VIEW");
  });
});

describe("an exchange of a made-to-order piece", () => {
  it("allows only damage, a defect or the wrong item, then places a linked replacement with nothing to pay", async () => {
    const o = await delivered(ben, true);
    const made = o.items.find((i) => i.customised)!;
    const ready = o.items.find((i) => !i.customised)!;
    expect(await createReturn(ben, ask(o.orderId, made.id, { remedy: "EXCHANGE", reason: "FIT_PREFERENCE" }), null, days(o.deliveredAt, 1))).toEqual({ kind: "unavailable", reason: "REASON" });
    const start = days(o.deliveredAt, 1);
    const req = await createReturn(ben, ask(o.orderId, made.id, { remedy: "EXCHANGE", reason: "WRONG_ITEM" }), evidence(), start);
    if (req.kind !== "created") throw new Error(JSON.stringify(req));
    await advanceReturn(req.returnId, new Date(start.getTime() + 5 * MINUTE));
    await advanceReturn(req.returnId, new Date(start.getTime() + 5 * MINUTE));

    const ret = await db.returnRequest.findUniqueOrThrow({ where: { id: req.returnId } });
    expect(ret.status).toBe("COMPLETED");
    const links = await db.exchangeLink.findMany({ where: { returnRequestId: req.returnId }, include: { replacementOrder: { include: { items: { include: { productionJob: true } } } } } });
    expect(links).toHaveLength(1);
    const replacement = links[0].replacementOrder!;
    expect(links[0].originalOrderItemId).toBe(made.id);
    expect(links[0].creditPaise).toBe(made.paidPaise);
    expect(replacement.items).toHaveLength(1);
    const item = replacement.items[0];
    expect(item).toMatchObject({ productId: made.productId, customised: true, paidPaise: 0n, exchangeCreditPaise: made.paidPaise });
    expect(item.configSnapshot).toEqual(made.configSnapshot);
    // The made piece is made again: a job, and no packing time until the weaver says it is ready.
    expect(item.productionJob).not.toBeNull();
    expect(replacement.nextDueAt).toBeNull();
    expect(await db.refundRequest.count({ where: { returnRequestId: req.returnId } })).toBe(0);
    expect(await db.paymentAttempt.count({ where: { checkoutAttemptId: replacement.checkoutAttemptId } })).toBe(0);

    const t = await getTracking(ben, replacement.id);
    expect(t?.replacementFor).toMatch(/^HH-/);
    expect(t?.stage).toBe("BEING_MADE");
    expect(t?.lines[0].returnAction).toBeNull();
    expect((await listOrders(ben)).some((x) => x.id === replacement.id)).toBe(true);
    expect(await getTracking(asha, replacement.id)).toBeNull();

    // The ready line of the same order is separate and can still be returned.
    expect(await createReturn(ben, ask(o.orderId, ready.id, { remedy: "REFUND", reason: "FIT_PREFERENCE" }), null, start)).toMatchObject({ kind: "created" });
  });
});

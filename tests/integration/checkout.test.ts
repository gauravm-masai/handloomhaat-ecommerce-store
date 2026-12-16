// A whole purchase against the development database: stitched saree and a plain
// one, measurements, a failed payment, a repeat, and who may read the order.
// It makes its own shoppers and removes them, and what they bought, afterwards.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { addLine, getCart } from "@/modules/cart/service";
import { confirmCheckout, getInvoice, getOrder, reviewCheckout } from "@/modules/checkout/service";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
// React's per-request cache is only available while rendering; outside it, call straight through.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const db = getDb();
const stamp = Date.now();
let anna = "";
let ben = "";
let stitchable: { slug: string; sku: string; stitching: Record<string, string>; basePaise: number };
let plainSaree: { slug: string; sku: string; basePaise: number };

const make = async (name: string) =>
  (await db.customer.create({ data: { email: `${name}.${stamp}@checkout-test.invalid`, name, birthDate: new Date("1990-01-01") }, select: { id: true } })).id;

const address = { recipientName: "Asha Rao", phone: "9876543210", line1: "12 Park Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001" };
const measures = { bust: "36", underbust: "32", waist: "30", shoulder: "14", armhole: "16", sleeveLength: "10", upperArm: "12", frontNeckDepth: "6", backNeckDepth: "7", blouseLength: "15.25" };
const form = (lineId: string | null, over: object = {}) => ({
  addressId: null,
  address,
  saveAddress: true,
  billing: null,
  gift: { wrap: false, message: "", hidePrices: false },
  measurements: lineId ? { [lineId]: measures } : {},
  ...over,
});
let n = 0;
const ref = () => `test-ref-${stamp}-${++n}`;

beforeAll(async () => {
  [anna, ben] = await Promise.all([make("anna"), make("ben")]);
  const pick = async (stitchingAllowed: boolean) =>
    db.product.findFirstOrThrow({
      // Pieces no automatic offer covers (one needing no code), so a live offer cannot change the prices these tests expect.
      where: { status: "PUBLISHED", memberOnly: false, stitchingAllowed, offers: { none: { offer: { code: null } } }, collections: { none: { collection: { offers: { some: { offer: { code: null } } } } } }, weaverId: { not: null }, variants: { some: { active: true, size: "" } } },
      include: { variants: { where: { active: true, size: "" }, take: 1 } },
    });
  const s = await pick(true);
  const options = s.stitchingOptions as Record<string, string[]>;
  stitchable = {
    slug: s.slug,
    sku: s.variants[0].sku,
    basePaise: Number(s.variants[0].pricePaise),
    stitching: Object.fromEntries(["designs", "necklines", "sleeves", "linings"].filter((k) => options[k]?.length).map((k) => [k, options[k].find((v) => v !== "Sleeveless") ?? options[k][0]])),
  };
  const p = await pick(false);
  plainSaree = { slug: p.slug, sku: p.variants[0].sku, basePaise: Number(p.variants[0].pricePaise) };
});

afterAll(async () => {
  await purgeShopper(db, anna);
  await purgeShopper(db, ben);
  await db.customer.deleteMany({ where: { id: { in: [anna, ben] } } });
  await db.$disconnect();
});

describe("checkout", () => {
  let orderId = "";
  let stitchedLine = "";
  let total = 0;

  it("refuses an empty bag and invalid details, creating no attempt", async () => {
    expect(await reviewCheckout(anna, form(null))).toEqual({ ok: false, reason: "empty" });
    await addLine(anna, { slug: stitchable.slug, sku: stitchable.sku, stitching: stitchable.stitching, customColour: null, quantity: 1 });
    await addLine(anna, { slug: plainSaree.slug, sku: plainSaree.sku, stitching: null, customColour: null, quantity: 2 });
    const cart = await getCart(anna);
    stitchedLine = cart.lines.find((l) => l.stitching)!.id;

    // No measurements, and a bad PIN: both are named.
    const bad = await reviewCheckout(anna, form(null, { address: { ...address, pincode: "12" } }));
    expect(bad).toMatchObject({ ok: false, reason: "invalid" });
    expect(bad.ok === false && "errors" in bad && bad.errors).toMatchObject({ "address.pincode": "pin", [`measure.${stitchedLine}.bust`]: "required" });
    expect(await db.checkoutAttempt.count({ where: { customerId: anna } })).toBe(0);
  });

  it("freezes a reviewed price: base plus the stitching fee, with the GST inside it", async () => {
    const review = await reviewCheckout(anna, form(stitchedLine));
    if (!review.ok) throw new Error(`review failed: ${JSON.stringify(review)}`);
    const fee = Math.max(79_900, Math.floor((stitchable.basePaise * 1000 + 500_000) / 1_000_000) * 100);
    total = stitchable.basePaise + fee + 2 * plainSaree.basePaise;
    expect(review.totalPaise).toBe(total);
    expect(review.taxPaise).toBe(Math.floor((2 * total * 1800 + 100 * 11_800) / (200 * 11_800)) * 100);
  });

  it("keeps the bag when the payment fails, then lets a new try succeed", async () => {
    const attempt = await db.checkoutAttempt.findFirstOrThrow({ where: { customerId: anna, status: "OPEN" } });
    const failRef = ref();
    expect(await confirmCheckout(anna, { attemptId: attempt.id, reference: failRef, method: "UPI", outcome: "FAILURE" })).toEqual({ kind: "failed", reference: failRef });
    // The same reference again gives the same recorded failure and does not record a second one.
    expect(await confirmCheckout(anna, { attemptId: attempt.id, reference: failRef, method: "UPI", outcome: "FAILURE" })).toEqual({ kind: "failed", reference: failRef });
    expect(await db.paymentAttempt.count({ where: { checkoutAttemptId: attempt.id } })).toBe(1);
    expect((await getCart(anna)).units).toBe(3);
    expect(await db.order.count({ where: { customerId: anna } })).toBe(0);

    const result = await confirmCheckout(anna, { attemptId: attempt.id, reference: ref(), method: "CARD", outcome: "SUCCESS" });
    if (result.kind !== "confirmed") throw new Error(`not confirmed: ${JSON.stringify(result)}`);
    orderId = result.orderId;
    expect((await getCart(anna)).lines).toHaveLength(0);
  });

  it("returns the same order for a repeat, a second tab or a new reference", async () => {
    const attempt = await db.checkoutAttempt.findFirstOrThrow({ where: { customerId: anna, status: "CONFIRMED" } });
    for (const reference of [ref(), ref()]) {
      const again = await confirmCheckout(anna, { attemptId: attempt.id, reference, method: "UPI", outcome: "SUCCESS" });
      expect(again).toMatchObject({ kind: "confirmed", orderId });
    }
    expect(await db.order.count({ where: { customerId: anna } })).toBe(1);
    expect(await db.invoice.count({ where: { orderId } })).toBe(1);
    expect(await db.mailMessage.count({ where: { eventKey: `order-confirmation:${orderId}` } })).toBe(1);
    const types = (await db.orderEvent.findMany({ where: { orderId }, select: { type: true } })).map((e) => e.type).sort();
    expect(types).toEqual(["INVOICE_ISSUED", "PAYMENT_VERIFIED", "PLACED"]);
  });

  it("saves the order with frozen lines, the measurements and an invoice that adds up", async () => {
    const order = await getOrder(anna, orderId);
    expect(order?.totalPaise).toBe(total);
    expect(order?.lines).toHaveLength(2);
    const blouse = order!.lines.find((l) => l.stitching)!;
    expect(blouse.measurements?.find((m) => m.key === "blouseLength")?.inches).toBe("15.25");
    expect(blouse.measurements).toHaveLength(10);
    expect(blouse.stitchingPaise).toBeGreaterThanOrEqual(79_900);
    expect(order!.lines.reduce((sum, l) => sum + l.totalPaise, 0)).toBe(total);

    const items = await db.orderItem.findMany({ where: { orderId } });
    expect(items.reduce((s, i) => s + Number(i.taxPaise), 0)).toBe(order!.taxPaise);
    expect(items.some((i) => i.customised)).toBe(true);

    const invoice = await getInvoice(anna, orderId);
    expect(invoice?.invoiceNumber).toMatch(/^INV-\d{4}-\d{6}$/);
    expect(invoice?.totalPaise).toBe(total);
    expect(invoice?.taxPaise).toBe(order!.taxPaise);
    expect(await db.address.count({ where: { customerId: anna } })).toBe(1);
  });

  it("keeps the order as bought when the product's price later changes", async () => {
    const variant = await db.variant.findUniqueOrThrow({ where: { sku: plainSaree.sku } });
    await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise + 500_000n } });
    try {
      expect((await getOrder(anna, orderId))?.totalPaise).toBe(total);
      expect((await getInvoice(anna, orderId))?.totalPaise).toBe(total);
    } finally {
      await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise } });
    }
  });

  it("never shows one shopper's order or invoice to another", async () => {
    expect(await getOrder(ben, orderId)).toBeNull();
    expect(await getInvoice(ben, orderId)).toBeNull();
    expect(await getOrder(ben, "not-an-id")).toBeNull();
    const attempt = await db.checkoutAttempt.findFirstOrThrow({ where: { customerId: anna } });
    expect(await confirmCheckout(ben, { attemptId: attempt.id, reference: ref(), method: "UPI", outcome: "SUCCESS" })).toEqual({ kind: "invalid" });
  });

  it("asks for a fresh review when the price moved after review, and when the bag changed", async () => {
    await addLine(ben, { slug: plainSaree.slug, sku: plainSaree.sku, stitching: null, customColour: null, quantity: 1 });
    const review = await reviewCheckout(ben, form(null));
    if (!review.ok) throw new Error("review failed");

    const variant = await db.variant.findUniqueOrThrow({ where: { sku: plainSaree.sku } });
    await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise + 100_000n } });
    try {
      const moved = await confirmCheckout(ben, { attemptId: review.attemptId, reference: ref(), method: "UPI", outcome: "SUCCESS" });
      expect(moved).toEqual({ kind: "review", reason: "QUOTE_CHANGED" });
    } finally {
      await db.variant.update({ where: { id: variant.id }, data: { pricePaise: variant.pricePaise } });
    }
    expect(await db.order.count({ where: { customerId: ben } })).toBe(0);

    await addLine(ben, { slug: plainSaree.slug, sku: plainSaree.sku, stitching: null, customColour: null, quantity: 1 });
    expect(await confirmCheckout(ben, { attemptId: review.attemptId, reference: ref(), method: "UPI", outcome: "SUCCESS" })).toEqual({ kind: "review", reason: "CART_CHANGED" });
  });

  it("keeps a separate billing address and drops gift options that are off", async () => {
    const billing = { ...address, recipientName: "Accounts Dept", pincode: "110001", city: "Delhi", state: "Delhi" };
    const review = await reviewCheckout(ben, form(null, { saveAddress: false, billing, gift: { wrap: false, message: "ignored", hidePrices: true } }));
    if (!review.ok) throw new Error("review failed");
    const done = await confirmCheckout(ben, { attemptId: review.attemptId, reference: ref(), method: "NET_BANKING", outcome: "SUCCESS" });
    if (done.kind !== "confirmed") throw new Error("not confirmed");
    const order = await getOrder(ben, done.orderId);
    expect(order?.billing?.recipientName).toBe("Accounts Dept");
    expect(order?.delivery.recipientName).toBe("Asha Rao");
    expect(order?.gift).toEqual({ wrap: false, message: "", hidePrices: false });
    expect(await db.address.count({ where: { customerId: ben } })).toBe(0);
  });
});

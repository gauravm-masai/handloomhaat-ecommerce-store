// Offers, points and reviews against the development database: a code and an
// automatic offer at checkout, points earned on delivery and spent on the next
// order, the rules for who may review, and the "Customers say" threshold.
// It makes its own shoppers and offers, and removes them, and what was bought,
// afterwards. It does not depend on the sample offers being there.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { addLine } from "@/modules/cart/service";
import { confirmCheckout, reviewCheckout } from "@/modules/checkout/service";
import { creditDelivery } from "@/modules/loyalty/service";
import { joinMembership, getMemberState } from "@/modules/loyalty/service";
import {
  getAggregate,
  getWritable,
  refreshSummary,
  submitReview,
} from "@/modules/reviews/service";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));
if (existsSync(".env")) process.loadEnvFile(".env");

const db = getDb();
const stamp = Date.now();
let anna = "";
let ben = "";
type Piece = { slug: string; sku: string; basePaise: number };
let kurta: Piece; // in the automatic ₹300 offer's collection
let plain: Piece; // covered by no automatic offer
const offerIds: string[] = [];
const ENDED = `ENDED${stamp}`;
const SPENT = `SPENT${stamp}`;

/** A ₹300 automatic offer on the everyday collection, one ended code and one with no uses left. */
async function makeOffers() {
  const { id: collectionId } = await db.collection.findUniqueOrThrow({ where: { slug: "everyday-handloom" }, select: { id: true } });
  const day = 86_400_000;
  const base = { type: "FIXED" as const, startsAt: new Date(Date.now() - 2 * day), endsAt: new Date(Date.now() + day) };
  for (const data of [
    { ...base, name: `Test automatic ${stamp}`, code: null, amountPaise: 30_000n, minSpendPaise: 200_000n, collections: { create: [{ collectionId }] } },
    { ...base, name: `Test ended ${stamp}`, code: ENDED, amountPaise: 10_000n, endsAt: new Date(Date.now() - day) },
    { ...base, name: `Test used up ${stamp}`, code: SPENT, amountPaise: 10_000n, totalLimit: 0 },
  ]) {
    offerIds.push((await db.offer.create({ data, select: { id: true } })).id);
  }
}

const make = async (name: string) =>
  (
    await db.customer.create({
      data: {
        email: `${name}.${stamp}@rewards-test.invalid`,
        name,
        birthDate: new Date("1990-01-01"),
      },
      select: { id: true },
    })
  ).id;
const address = {
  recipientName: "Asha Rao",
  phone: "9876543210",
  line1: "12 Park Road",
  line2: "",
  city: "Pune",
  state: "Maharashtra",
  pincode: "411001",
};
const form = (benefits: object = {}) => ({
  addressId: null,
  address,
  saveAddress: false,
  billing: null,
  gift: { wrap: false, message: "", hidePrices: false },
  measurements: {},
  benefits: { code: "", points: 0, gift: false, ...benefits },
});
let n = 0;
const ref = () => `rewards-ref-${stamp}-${++n}`;

async function buy(customerId: string, piece: Piece, benefits: object = {}) {
  await addLine(customerId, {
    slug: piece.slug,
    sku: piece.sku,
    stitching: null,
    customColour: null,
    quantity: 1,
  });
  const review = await reviewCheckout(customerId, form(benefits));
  if (!review.ok) throw new Error(`review failed: ${JSON.stringify(review)}`);
  const attempt = await db.checkoutAttempt.findFirstOrThrow({
    where: { customerId, status: "OPEN" },
  });
  const result = await confirmCheckout(customerId, {
    attemptId: attempt.id,
    reference: ref(),
    method: "UPI",
    outcome: "SUCCESS",
  });
  if (result.kind !== "confirmed")
    throw new Error(`not confirmed: ${JSON.stringify(result)}`);
  return { orderId: result.orderId, review };
}

/** Marks an order delivered the way the fulfilment step does, with the points credited in the same transaction. */
const deliver = (orderId: string) =>
  db.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orderId },
      data: { status: "DELIVERED" },
    });
    await creditDelivery(tx, orderId, new Date());
  });

beforeAll(async () => {
  [anna, ben] = await Promise.all([make("anna"), make("ben")]);
  await makeOffers();
  const find = (where: object) =>
    db.product.findFirstOrThrow({
      where: {
        status: "PUBLISHED",
        memberOnly: false,
        stitchingAllowed: false,
        customColourAllowed: false,
        weaverId: { not: null },
        ...where,
      },
      include: {
        variants: {
          where: {
            active: true,
            size: "",
            pricePaise: { gte: 300_000n, lte: 900_000n },
          },
          take: 1,
        },
      },
    });
  const k = await find({
    collections: { some: { collection: { slug: "everyday-handloom" } } },
    variants: {
      some: {
        active: true,
        size: "",
        pricePaise: { gte: 300_000n, lte: 900_000n },
      },
    },
  });
  kurta = {
    slug: k.slug,
    sku: k.variants[0].sku,
    basePaise: Number(k.variants[0].pricePaise),
  };
  const p = await find({
    offers: { none: { offer: { code: null } } },
    collections: {
      none: { collection: { offers: { some: { offer: { code: null } } } } },
    },
    variants: {
      some: {
        active: true,
        size: "",
        pricePaise: { gte: 300_000n, lte: 900_000n },
      },
    },
  });
  plain = {
    slug: p.slug,
    sku: p.variants[0].sku,
    basePaise: Number(p.variants[0].pricePaise),
  };
});

afterAll(async () => {
  for (const id of [anna, ben]) {
    await db.reviewSummary.deleteMany({
      where: { product: { reviews: { some: { customerId: id } } } },
    });
    await purgeShopper(db, id);
  }
  await db.customer.deleteMany({ where: { id: { in: [anna, ben] } } });
  await db.offer.deleteMany({ where: { id: { in: offerIds } } });
  await db.$disconnect();
});

describe("offers at checkout", { timeout: 30_000 }, () => {
  it("applies the automatic offer and records its use once", async () => {
    const { orderId, review } = await buy(ben, kurta);
    expect(review.totalPaise).toBe(kurta.basePaise - 30_000);
    expect(await db.offerRedemption.count({ where: { orderId } })).toBe(1);
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId } });
    expect(Number(item.discountPaise)).toBe(30_000);
  });

  it("refuses an ended offer and one with no uses left, naming the reason", async () => {
    await addLine(ben, {
      slug: plain.slug,
      sku: plain.sku,
      stitching: null,
      customColour: null,
      quantity: 1,
    });
    for (const code of [ENDED, SPENT, "NOSUCHCODE"]) {
      const result = await reviewCheckout(ben, form({ code }));
      expect(result).toMatchObject({ ok: false, reason: "benefits" });
    }
    await db.cartLine.deleteMany({ where: { customerId: ben } });
    await db.checkoutAttempt.deleteMany({
      where: { customerId: ben, status: "OPEN" },
    });
  });
});

describe("points", { timeout: 30_000 }, () => {
  let first = "";
  it("earns points on delivery, once, and moves the member to the right tier", async () => {
    expect((await joinMembership(anna)).created).toBe(true);
    expect((await joinMembership(anna)).created).toBe(false);
    first = (await buy(anna, plain)).orderId;
    await deliver(first);
    await deliver(first); // a repeat must not credit twice
    const state = await getMemberState(db, anna, new Date());
    const expected = Math.round(plain.basePaise / 10_000);
    expect(state?.tier).toBe("SILVER");
    expect(state?.pointsAvailable).toBe(expected);
    expect(
      await db.pointsEntry.count({
        where: { membership: { customerId: anna }, kind: "EARN" },
      }),
    ).toBe(1);
  });

  it("spends points on the next order, never more than the balance, and the server sets the amount", async () => {
    const state = await getMemberState(db, anna, new Date());
    const points = state!.pointsAvailable;
    // Asking for more than the balance takes off only what is held; the server sets the amount.
    await addLine(anna, {
      slug: plain.slug,
      sku: plain.sku,
      stitching: null,
      customColour: null,
      quantity: 1,
    });
    const over = await reviewCheckout(anna, form({ points: points + 1_000 }));
    // Either refused, or priced with no more than the balance: never more off than the points held.
    if (over.ok)
      expect(over.totalPaise).toBeGreaterThanOrEqual(
        plain.basePaise - points * 100,
      );
    else expect(over).toMatchObject({ reason: "benefits" });
    await db.cartLine.deleteMany({ where: { customerId: anna } });
    await db.checkoutAttempt.deleteMany({
      where: { customerId: anna, status: "OPEN" },
    });
    const { orderId, review } = await buy(anna, plain, { points });
    expect(review.totalPaise).toBe(plain.basePaise - points * 100);
    expect(
      await db.pointsEntry.count({
        where: { membership: { customerId: anna }, kind: "REDEEM" },
      }),
    ).toBeGreaterThan(0);
    expect((await getMemberState(db, anna, new Date()))?.pointsAvailable).toBe(
      0,
    );
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId } });
    expect(Number(item.pointsPaise)).toBe(points * 100);
  });
});

describe("reviews", () => {
  it("lets only the buyer review a delivered line, once", async () => {
    const order = await db.order.findFirstOrThrow({
      where: { customerId: anna, status: "DELIVERED" },
      include: { items: true },
    });
    const itemId = order.items[0].id;
    expect((await getWritable(ben, itemId)).state).toBe("NOT_FOUND"); // another shopper's line
    expect(
      await submitReview(
        ben,
        { orderItemId: itemId, rating: 5, body: "Not mine" },
        [],
      ),
    ).toMatchObject({ kind: "not_allowed" });
    expect(
      await submitReview(
        anna,
        { orderItemId: itemId, rating: 9, body: "x" },
        [],
      ),
    ).toMatchObject({ kind: "invalid" });
    const created = await submitReview(
      anna,
      { orderItemId: itemId, rating: 4, body: "Soft drape and true colours." },
      [],
    );
    expect(created.kind).toBe("created");
    expect(
      (
        await submitReview(
          anna,
          { orderItemId: itemId, rating: 1, body: "Again" },
          [],
        )
      ).kind,
    ).toBe("existing");
    const productId = order.items[0].productId;
    expect(await getAggregate(productId)).toMatchObject({
      count: 1,
      average: 4,
    });
  });

  it("shows no summary below three reviews and never calls the model", async () => {
    const order = await db.order.findFirstOrThrow({
      where: { customerId: anna, status: "DELIVERED" },
      include: { items: true },
    });
    const generate = vi.fn(async () => "{}");
    expect(["unchanged", "removed"]).toContain(
      await refreshSummary(order.items[0].productId, generate),
    );
    expect(generate).not.toHaveBeenCalled();
  });
});

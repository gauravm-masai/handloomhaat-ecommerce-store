// Runs against the development database. Every test rolls back.
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");

type Tx = Prisma.TransactionClient;
const ROLLBACK = new Error("rollback");

async function inRollback(work: (tx: Tx) => Promise<void>) {
  try {
    await getDb().$transaction(
      async (tx) => {
        await work(tx);
        throw ROLLBACK;
      },
      { maxWait: 15_000, timeout: 30_000 },
    );
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
}

/** Passes only if the database refuses the write for the named reason. */
async function expectRefused(work: (tx: Tx) => Promise<unknown>, reason: RegExp) {
  const run = inRollback(async (tx) => {
    await work(tx);
  });
  const error = await run.then(
    () => undefined,
    (e: unknown) => e as Error & { meta?: unknown },
  );
  expect(error, "the write was accepted").toBeDefined();
  expect(`${error?.message} ${JSON.stringify(error?.meta)}`).toMatch(reason);
}

const unique = () => randomUUID();

const shopper = (tx: Tx, email = `${unique()}@example.test`) =>
  tx.customer.create({
    data: { email, name: "Test Shopper", birthDate: new Date("1990-01-01") },
  });

async function catalog(tx: Tx, pricePaise = 500_000n) {
  const id = unique();
  const product = await tx.product.create({
    data: { code: id, slug: id, name: "Test saree" },
  });
  const variant = await tx.variant.create({
    data: { productId: product.id, sku: id, pricePaise },
  });
  return { product, variant };
}

async function checkout(tx: Tx) {
  const customer = await shopper(tx);
  const attempt = await tx.checkoutAttempt.create({
    data: { customerId: customer.id, cartVersion: 1n, quoteJson: {}, quoteHash: "x" },
  });
  return { customer, attempt };
}

const pay = (tx: Tx, checkoutAttemptId: string, outcome: "SUCCESS" | "FAILURE") =>
  tx.paymentAttempt.create({
    data: { checkoutAttemptId, reference: unique(), method: "UPI", amountPaise: 100n, outcome },
  });

const order = (tx: Tx, customerId: string, checkoutAttemptId: string) =>
  tx.order.create({
    data: {
      customerId,
      checkoutAttemptId,
      purchasedCartVersion: 1n,
      addressSnapshot: {},
      policySnapshot: {},
      promisedDate: new Date("2027-01-01"),
      totalPaise: 100n,
    },
  });

describe("database rules", { timeout: 40_000 }, () => {
  afterAll(async () => {
    await getDb().$disconnect();
  });

  it("protects every table with row level security", async () => {
    const open = await getDb().$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity`;
    expect(open).toEqual([]);
  });

  it("keeps a shopper email unique", async () => {
    await expectRefused(async (tx) => {
      const email = `${unique()}@example.test`;
      await shopper(tx, email);
      await shopper(tx, email);
    }, /unique|P2002/i);
  });

  it("refuses an email that differs only in case", async () => {
    await expectRefused(
      (tx) => shopper(tx, `Upper-${unique()}@example.test`),
      /customer_email_lower/,
    );
  });

  it("refuses a free or negative price", async () => {
    await expectRefused((tx) => catalog(tx, 0n), /variant_price_positive/);
  });

  it("refuses to publish an incomplete product", async () => {
    await expectRefused(async (tx) => {
      const { product } = await catalog(tx);
      await tx.product.update({ where: { id: product.id }, data: { status: "PUBLISHED" } });
    }, /product_published_is_complete/);
  });

  it("refuses a cart quantity of zero", async () => {
    await expectRefused(async (tx) => {
      const customer = await shopper(tx);
      const { variant } = await catalog(tx);
      await tx.cartLine.create({
        data: {
          customerId: customer.id,
          variantId: variant.id,
          configKey: "plain",
          configSnapshot: {},
          quantity: 0,
          firstPricePaise: variant.pricePaise,
        },
      });
    }, /cart_line_quantity_positive/);
  });

  it("keeps failed payments and accepts one success after them", async () => {
    await inRollback(async (tx) => {
      const { attempt } = await checkout(tx);
      await pay(tx, attempt.id, "FAILURE");
      await pay(tx, attempt.id, "FAILURE");
      await pay(tx, attempt.id, "SUCCESS");
      expect(await tx.paymentAttempt.count({ where: { checkoutAttemptId: attempt.id } })).toBe(3);
    });
  });

  it("refuses a second successful payment for one checkout", async () => {
    await expectRefused(async (tx) => {
      const { attempt } = await checkout(tx);
      await pay(tx, attempt.id, "SUCCESS");
      await pay(tx, attempt.id, "SUCCESS");
    }, /unique|P2002/i);
  });

  it("creates at most one order per checkout attempt", async () => {
    await expectRefused(async (tx) => {
      const { customer, attempt } = await checkout(tx);
      await order(tx, customer.id, attempt.id);
      await order(tx, customer.id, attempt.id);
    }, /unique|P2002/i);
  });

  it("buys one cart version only once, even from two attempts", async () => {
    await expectRefused(async (tx) => {
      const { customer, attempt } = await checkout(tx);
      const second = await tx.checkoutAttempt.create({
        data: { customerId: customer.id, cartVersion: 1n, quoteJson: {}, quoteHash: "y" },
      });
      await order(tx, customer.id, attempt.id);
      await order(tx, customer.id, second.id);
    }, /unique|P2002/i);
  });

  it("refuses two active offers with the same code", async () => {
    await expectRefused(async (tx) => {
      const data = {
        name: "Test",
        code: unique().toUpperCase(),
        type: "PERCENT" as const,
        percentBps: 1000,
        startsAt: new Date("2027-01-01"),
        endsAt: new Date("2027-02-01"),
      };
      await tx.offer.create({ data });
      await tx.offer.create({ data });
    }, /unique|P2002/i);
  });

  it("refuses an offer that covers a product which does not exist", async () => {
    await expectRefused(async (tx) => {
      const offer = await tx.offer.create({
        data: {
          name: "Test",
          type: "PERCENT",
          percentBps: 1000,
          startsAt: new Date("2027-01-01"),
          endsAt: new Date("2027-02-01"),
        },
      });
      await tx.offerProduct.create({ data: { offerId: offer.id, productId: unique() } });
    }, /foreign key|P2003/i);
  });

  it("does not let the audit log be changed", async () => {
    await expectRefused(async (tx) => {
      const entry = await tx.auditLog.create({
        data: { actorKind: "SYSTEM", action: "test", target: "test", changes: {} },
      });
      await tx.auditLog.delete({ where: { id: entry.id } });
    }, /append only/);
  });
});

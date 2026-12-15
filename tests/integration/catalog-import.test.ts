// CAT-01: import twice with one bad row. Runs against the development
// database. Every test rolls back; storage is an in-memory stand-in.
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { ImageSource } from "@/modules/catalog/import/images";
import { buildPlan, type Plan } from "@/modules/catalog/import/plan";
import { runImport, type ImportDeps } from "@/modules/catalog/import/run";
import { UserError } from "@/modules/catalog/import/errors";
import type { CatalogStorage } from "@/modules/catalog/import/storage";
import { productRow, productsCsv, weaverRow, weaversCsv } from "../support/catalog-csv";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");

type Tx = Prisma.TransactionClient;
const ROLLBACK = new Error("rollback");
const LONG = 180_000;

async function inRollback(work: (tx: Tx) => Promise<void>) {
  try {
    await getDb().$transaction(
      async (tx) => {
        await work(tx);
        throw ROLLBACK;
      },
      { maxWait: 15_000, timeout: LONG },
    );
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
}

function memoryStorage() {
  const objects = new Map<string, string>();
  const storage: CatalogStorage = {
    async list(folder) {
      return [...objects.keys()].filter((key) => key.startsWith(`${folder}/`));
    },
    async upload(key, bytes) {
      if (key.includes("boom")) throw new UserError(`could not upload ${key}: simulated failure`);
      objects.set(key, bytes.toString());
    },
    async remove(keys) {
      keys.forEach((key) => objects.delete(key));
    },
  };
  return { storage, objects };
}

const images: ImageSource = {
  inspect: async () => ({ ok: true, contentType: "image/jpeg" }),
  read: async (file) => ({ bytes: Buffer.from(file), contentType: "image/jpeg" }),
};

/** A fresh set of codes, so tests never meet each other's or the real catalogue's rows. */
function names() {
  const u = randomUUID().slice(0, 8);
  return {
    weaver: `WT${u}`,
    a: `IT${u}A`,
    b: `IT${u}B`,
    c: `IT${u}C`,
    category: `It${u} Sarees > It${u} Silk`,
    collection: `It${u} Edit`,
  };
}

function plan(n: ReturnType<typeof names>, extra: Record<string, string>[] = [], over: Record<string, string> = {}): Plan {
  const base = { weaver_code: n.weaver, category: n.category, collections: n.collection, ...over };
  return buildPlan(
    productsCsv([
      productRow({ ...base, product_code: n.a, sku: `${n.a}-RED`, name: `Alpha ${n.a}`, image_files: `${n.a}-1.jpg|${n.a}-2.jpg`, try_on_image_file: `${n.a}-1.jpg` }),
      productRow({ ...base, product_code: n.b, sku: `${n.b}-S`, size: "S", name: `Beta ${n.b}`, image_files: `${n.b}-1.jpg`, image_alt_texts: "Front", try_on_image_file: `${n.b}-1.jpg` }),
      productRow({ ...base, product_code: n.b, sku: `${n.b}-M`, size: "M", name: `Beta ${n.b}`, image_files: `${n.b}-1.jpg`, image_alt_texts: "Front", try_on_image_file: `${n.b}-1.jpg` }),
      ...extra.map((row) => productRow({ ...base, ...row })),
    ]),
    weaversCsv([weaverRow({ weaver_code: n.weaver, name: `Weaver ${n.weaver}`, portfolio_image_files: `${n.weaver}-1.jpg` })]),
  );
}

const deps = (tx: Tx, storage: CatalogStorage): ImportDeps => ({
  runTx: (work) => work(tx),
  storage,
  images,
  now: () => new Date("2026-12-15T10:00:00Z"),
});

const counts = (tx: Tx, n: ReturnType<typeof names>) =>
  Promise.all([
    tx.product.count({ where: { code: { in: [n.a, n.b, n.c] } } }),
    tx.variant.count({ where: { product: { code: { in: [n.a, n.b, n.c] } } } }),
    tx.productImage.count({ where: { product: { code: { in: [n.a, n.b, n.c] } } } }),
    tx.collectionProduct.count({ where: { product: { code: { in: [n.a, n.b, n.c] } } } }),
    tx.weaver.count({ where: { code: n.weaver } }),
  ]);

describe("catalogue import (CAT-01)", () => {
  it("reports the bad row, loads the good products, and a second run changes nothing", async () => {
    const n = names();
    const { storage, objects } = memoryStorage();
    await inRollback(async (tx) => {
      const input = plan(n, [{ product_code: n.c, sku: `${n.c}-X`, name: "Gamma", price_inr: "0", image_files: `${n.c}-1.jpg`, image_alt_texts: "x", try_on_image_file: `${n.c}-1.jpg` }]);
      expect(input.rejections).toHaveLength(1);
      expect(input.rejections[0]).toMatchObject({ key: n.c, row: 5 });

      const first = await runImport(input, deps(tx, storage), { dryRun: false });
      expect(first.failures).toEqual([]);
      expect(first.weavers).toEqual({ created: 1, updated: 0, unchanged: 0 });
      expect(first.products).toEqual({ created: 2, updated: 0, unchanged: 0 });
      expect(first.variants).toEqual({ created: 3, updated: 0, unchanged: 0 });
      expect(await counts(tx, n)).toEqual([2, 3, 3, 2, 1]); // products, variants, pictures, collection links, weaver

      const alpha = await tx.product.findUniqueOrThrow({
        where: { code: n.a },
        include: { images: { orderBy: { position: "asc" } }, category: { include: { parent: true } } },
      });
      expect(alpha.status).toBe("PUBLISHED");
      expect(alpha.publishedAt).not.toBeNull();
      expect(alpha.version).toBe(1);
      expect(alpha.images.map((i) => [i.objectKey, i.position, i.isTryOn])).toEqual([
        [`products/${n.a}/${n.a}-1.jpg`, 0, true],
        [`products/${n.a}/${n.a}-2.jpg`, 1, false],
      ]);
      expect(alpha.category?.parent).not.toBeNull();
      expect(alpha.stitchingOptions).toMatchObject({ designs: ["Classic"] });
      expect(await tx.product.findUnique({ where: { code: n.c } })).toBeNull();
      expect(objects.size).toBe(1 + 2 + 1); // portfolio, two pictures of A, one of B

      const second = await runImport(input, deps(tx, storage), { dryRun: false });
      expect(second.products).toEqual({ created: 0, updated: 0, unchanged: 2 });
      expect(second.weavers).toEqual({ created: 0, updated: 0, unchanged: 1 });
      expect(second.variants).toEqual({ created: 0, updated: 0, unchanged: 3 });
      expect(second.failures).toEqual([]);
      expect(await counts(tx, n)).toEqual([2, 3, 3, 2, 1]);
      expect((await tx.product.findUniqueOrThrow({ where: { code: n.a } })).version).toBe(1);
      expect(objects.size).toBe(4);
    });
  }, LONG);

  it("updates a changed price and name, keeps the page address and bumps the version", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      await runImport(plan(n), deps(tx, storage), { dryRun: false });
      const before = await tx.product.findUniqueOrThrow({ where: { code: n.a } });

      const priceOnly = await runImport(plan(n, [], { price_inr: "19000" }), deps(tx, storage), { dryRun: false });
      expect(priceOnly.variants.updated).toBe(3);
      expect(priceOnly.products.updated).toBe(2);
      const variant = await tx.variant.findUniqueOrThrow({ where: { sku: `${n.a}-RED` } });
      expect(variant.pricePaise).toBe(1_900_000n);

      const renamed = plan(n, [], { description: "A new description." });
      const result = await runImport(renamed, deps(tx, storage), { dryRun: false });
      expect(result.products.updated).toBe(2);
      const after = await tx.product.findUniqueOrThrow({ where: { code: n.a } });
      expect(after.slug).toBe(before.slug);
      expect(after.version).toBe(before.version + 1);
      expect(after.description).toBe("A new description.");
    });
  }, LONG);

  it("never moves a SKU to another product, and uploads nothing for the refused product", async () => {
    const n = names();
    const { storage, objects } = memoryStorage();
    await inRollback(async (tx) => {
      await runImport(plan(n), deps(tx, storage), { dryRun: false });
      const stored = objects.size;

      // The file checks catch a repeated SKU, so build the plan by hand: product C
      // claims the SKU that product A already owns in the database.
      const lone = plan(n);
      const stolen = {
        ...lone,
        products: [{ ...(lone.products[0] as NonNullable<(typeof lone.products)[number]>), code: n.c, name: "Thief" }],
      };
      const result = await runImport(stolen, deps(tx, storage), { dryRun: false });
      expect(result.products.created).toBe(0);
      expect(result.failures).toEqual([{ key: n.c, reason: `sku ${n.a}-RED already belongs to product ${n.a}` }]);
      expect(await tx.product.findUnique({ where: { code: n.c } })).toBeNull();
      expect(objects.size).toBe(stored);
      expect((await tx.variant.findUniqueOrThrow({ where: { sku: `${n.a}-RED` } })).productId).toBe(
        (await tx.product.findUniqueOrThrow({ where: { code: n.a } })).id,
      );
    });
  }, LONG);

  it("removes pictures it added when a later picture fails, and saves no rows", async () => {
    const n = names();
    const { storage, objects } = memoryStorage();
    await inRollback(async (tx) => {
      const input = plan(n, [], {});
      const boom = {
        ...input,
        products: input.products.map((p) =>
          p.code === n.a ? { ...p, images: [...p.images, { file: "boom.jpg", altText: "x", position: 2, variantSku: null, isTryOn: false }] } : p,
        ),
      };
      const result = await runImport(boom, deps(tx, storage), { dryRun: false });
      expect(result.failures).toHaveLength(1);
      expect(result.failures[0]).toMatchObject({ key: n.a });
      expect(result.failures[0]?.reason).toMatch(/could not upload/);
      expect(await tx.product.findUnique({ where: { code: n.a } })).toBeNull();
      expect([...objects.keys()].filter((key) => key.startsWith(`products/${n.a}/`))).toEqual([]);
      expect(result.products.created).toBe(1); // product B was not affected
    });
  }, LONG);

  it("mirrors the file: a dropped picture and a dropped collection are removed", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      await runImport(plan(n), deps(tx, storage), { dryRun: false });
      const fewer = plan(n, [], { collections: `${n.collection}|Another ${n.collection}` });
      const trimmed = { ...fewer, products: fewer.products.map((p) => (p.code === n.a ? { ...p, images: p.images.slice(0, 1) } : p)) };
      await runImport(trimmed, deps(tx, storage), { dryRun: false });
      expect(await tx.productImage.count({ where: { product: { code: n.a } } })).toBe(1);
      expect(await tx.collectionProduct.count({ where: { product: { code: n.a } } })).toBe(2);

      await runImport(plan(n), deps(tx, storage), { dryRun: false });
      expect(await tx.collectionProduct.count({ where: { product: { code: n.a } } })).toBe(1);
    });
  }, LONG);

  it("does not republish a product a manager withdrew", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      await runImport(plan(n), deps(tx, storage), { dryRun: false });
      await tx.product.update({ where: { code: n.a }, data: { status: "UNPUBLISHED" } });
      await runImport(plan(n), deps(tx, storage), { dryRun: false });
      expect((await tx.product.findUniqueOrThrow({ where: { code: n.a } })).status).toBe("UNPUBLISHED");
    });
  }, LONG);

  it("a dry run reports what would happen and writes nothing", async () => {
    const n = names();
    const { storage, objects } = memoryStorage();
    const real: ImportDeps = {
      runTx: (work, timeoutMs) => getDb().$transaction(work, { maxWait: 15_000, timeout: timeoutMs ?? LONG }),
      storage,
      images,
      now: () => new Date(),
    };
    const summary = await runImport(plan(n), real, { dryRun: true });
    expect(summary.products).toEqual({ created: 2, updated: 0, unchanged: 0 });
    expect(summary.weavers.created).toBe(1);
    expect(objects.size).toBe(0);
    expect(await getDb().product.count({ where: { code: { in: [n.a, n.b] } } })).toBe(0);
    expect(await getDb().weaver.count({ where: { code: n.weaver } })).toBe(0);
  }, LONG);
});

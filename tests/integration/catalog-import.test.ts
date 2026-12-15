// CAT-01: import twice with one bad row. Needs the database with migration
// 20261217000000_catalogue_rebuild applied. Every test rolls back; storage is an
// in-memory stand-in and pictures are made up in memory.
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { AssetReport, PortfolioAsset, ProductAsset } from "@/modules/catalog/import/assets";
import { buildPlan, type Plan } from "@/modules/catalog/import/plan";
import { runImport, type ImportDeps } from "@/modules/catalog/import/run";
import { UserError } from "@/modules/catalog/import/errors";
import { VARIATION_FILES, VARIATION_NAMES, PROCESSING_VERSION, type VariationName } from "@/modules/media/image-config";
import { baseKey, masterKey, versionHashOf } from "@/modules/media/image-keys";
import type { PreparedImage, VariationFile } from "@/modules/media/image-service";
import type { MediaStorage } from "@/modules/media/storage";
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
  const k = (bucket: string, key: string) => `${bucket}:${key}`;
  const storage = {
    async list(bucket: string, folder: string) {
      return [...objects].filter(([key]) => key.startsWith(k(bucket, `${folder}/`))).map(([key, body]) => ({ key: key.slice(bucket.length + 1), size: body.length }));
    },
    async upload(bucket: string, key: string, bytes: Buffer) {
      if (key.includes("boom")) throw new UserError(`could not upload ${key}: simulated failure`);
      objects.set(k(bucket, key), bytes.toString());
    },
  } as unknown as MediaStorage;
  return { storage, objects };
}

/** A picture with every size, made up in memory. `salt` changes its checksum. */
function prepared(owner: "products" | "weavers", code: string, file: string, tryOn: boolean, salt = ""): PreparedImage {
  const identifier = file.replace(/\.[a-z]+$/, "");
  const checksum = Buffer.from(`${file}${salt}`).toString("hex").padEnd(64, "0").slice(0, 64);
  const base = baseKey(owner, code, identifier, versionHashOf(checksum));
  const names = VARIATION_NAMES.filter((n) => tryOn || n !== "try-on") as VariationName[];
  const variations: VariationFile[] = names.map((name, i) => ({
    name,
    width: 160 * (i + 1),
    height: 200 * (i + 1),
    mimeType: VARIATION_FILES[name].mimeType,
    sizeBytes: 10 + i,
    checksum: `${name}${checksum}`.slice(0, 64),
    read: async () => Buffer.from(`${file}:${name}`),
  }));
  return {
    owner, ownerCode: code, identifier, versionHash: versionHashOf(checksum), baseKey: base, masterKey: masterKey(base, file),
    master: { fileName: file, width: 1920, height: 2400, mimeType: "image/jpeg", sizeBytes: 100, checksum, read: async () => Buffer.from(file) },
    variations, processingVersion: PROCESSING_VERSION, warnings: [],
  };
}

/** The checked pictures for a plan, as the importer would build them from the files. */
function assetsFor(plan: Plan, salt = ""): AssetReport {
  const products = new Map<string, ProductAsset>();
  const byProduct = new Map<string, Map<string, ProductAsset>>();
  for (const p of plan.products) {
    const files = new Map<string, ProductAsset>();
    for (const image of p.images) {
      const asset: ProductAsset = { batch: "batch-1", file: image.file, role: image.position === 0 ? "FRONT" : "DETAIL", prepared: prepared("products", p.code, image.file, image.isTryOn, salt), sourceWidth: 1120, sourceHeight: 1400, enlarged: true };
      files.set(image.file, asset);
      products.set(`batch-1|${image.file}`, asset);
    }
    byProduct.set(p.code, files);
  }
  const portfolio = new Map<string, PortfolioAsset>();
  for (const w of plan.weavers) {
    for (const item of w.portfolio) portfolio.set(`${w.code}|${item.file}`, { file: item.file, prepared: prepared("weavers", w.code, item.file, false), sourceWidth: 400, sourceHeight: 500 });
  }
  return { plan, products, byProduct, portfolio, warnings: [], stats: { productImages: products.size, portfolioImages: portfolio.size, variations: 0, webpVariations: 0, tryOnVariations: 0, bytesDerivatives: 0, bytesMasters: 0 } };
}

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

const deps = (tx: Tx, storage: MediaStorage): ImportDeps => ({
  runTx: (work) => work(tx),
  storage,
  now: () => new Date("2026-12-15T10:00:00Z"),
});

/** Runs the import the way the command does: the plan and its checked pictures. */
const run = (input: Plan, tx: Tx, storage: MediaStorage, options = { dryRun: false }, salt = "") =>
  runImport(input, assetsFor(input, salt), deps(tx, storage), options);

const counts = (tx: Tx, n: ReturnType<typeof names>) =>
  Promise.all([
    tx.product.count({ where: { code: { in: [n.a, n.b, n.c] } } }),
    tx.variant.count({ where: { product: { code: { in: [n.a, n.b, n.c] } } } }),
    tx.productImage.count({ where: { product: { code: { in: [n.a, n.b, n.c] } } } }),
    tx.imageVariation.count({ where: { productImage: { product: { code: { in: [n.a, n.b, n.c] } } } } }),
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

      const first = await run(input, tx, storage);
      expect(first.failures).toEqual([]);
      expect(first.weavers).toEqual({ created: 1, updated: 0, unchanged: 0 });
      expect(first.products).toEqual({ created: 2, updated: 0, unchanged: 0 });
      expect(first.variants).toEqual({ created: 3, updated: 0, unchanged: 0 });
      expect(await counts(tx, n)).toEqual([2, 3, 3, 23, 2, 1]); // products, variants, pictures, stored sizes, collection links, weaver

      const alpha = await tx.product.findUniqueOrThrow({
        where: { code: n.a },
        include: { images: { orderBy: { position: "asc" } }, category: { include: { parent: true } } },
      });
      expect(alpha.status).toBe("PUBLISHED");
      expect(alpha.publishedAt).not.toBeNull();
      expect(alpha.version).toBe(1);
      expect(alpha.images.map((i) => [i.identifier, i.position, i.isTryOn, i.role, i.kinds.length, i.enlarged])).toEqual([
        [`${n.a}-1`, 0, true, "FRONT", 8, true],
        [`${n.a}-2`, 1, false, "DETAIL", 7, true],
      ]);
      expect(alpha.images[0]?.baseKey).toMatch(new RegExp(`^products/${n.a}/${n.a}-1/[0-9a-f]{24}$`));
      expect(alpha.images[0]?.masterKey).toBe(`${alpha.images[0]?.baseKey}/master.jpg`);
      const sizes = await tx.imageVariation.findMany({ where: { productImageId: alpha.images[0]?.id }, orderBy: { kind: "asc" } });
      expect(sizes.map((v) => v.objectKey.split("/").pop()).sort()).toEqual(
        ["large.webp", "medium.webp", "small.webp", "thumbnail.webp", "try-on.jpg", "xl.webp", "xxl.webp", "zoom.webp"],
      );
      expect(sizes.find((v) => v.kind === "TRY_ON")?.mimeType).toBe("image/jpeg");
      expect(alpha.category?.parent).not.toBeNull();
      expect(alpha.stitchingOptions).toMatchObject({ designs: ["Classic"] });
      expect(await tx.product.findUnique({ where: { code: n.c } })).toBeNull();
      expect(objects.size).toBe(8 + 9 + 8 + 9); // portfolio, two pictures of A, one of B: every size plus the original

      const second = await run(input, tx, storage);
      expect(second.products).toEqual({ created: 0, updated: 0, unchanged: 2 });
      expect(second.weavers).toEqual({ created: 0, updated: 0, unchanged: 1 });
      expect(second.variants).toEqual({ created: 0, updated: 0, unchanged: 3 });
      expect(second.failures).toEqual([]);
      expect(await counts(tx, n)).toEqual([2, 3, 3, 23, 2, 1]);
      expect((await tx.product.findUniqueOrThrow({ where: { code: n.a } })).version).toBe(1);
      expect(objects.size).toBe(34); // nothing uploaded twice
    });
  }, LONG);

  it("updates a changed price and name, keeps the page address and bumps the version", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      await run(plan(n), tx, storage);
      const before = await tx.product.findUniqueOrThrow({ where: { code: n.a } });

      const priceOnly = await run(plan(n, [], { price_inr: "19000" }), tx, storage);
      expect(priceOnly.variants.updated).toBe(3);
      expect(priceOnly.products.updated).toBe(2);
      const variant = await tx.variant.findUniqueOrThrow({ where: { sku: `${n.a}-RED` } });
      expect(variant.pricePaise).toBe(1_900_000n);

      const renamed = plan(n, [], { description: "A new description." });
      const result = await run(renamed, tx, storage);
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
      await run(plan(n), tx, storage);
      const stored = objects.size;

      // The file checks catch a repeated SKU, so build the plan by hand: product C
      // claims the SKU that product A already owns in the database.
      const lone = plan(n);
      const stolen = {
        ...lone,
        products: [{ ...(lone.products[0] as NonNullable<(typeof lone.products)[number]>), code: n.c, name: "Thief" }],
      };
      const result = await run(stolen, tx, storage);
      expect(result.products.created).toBe(0);
      expect(result.failures).toEqual([{ key: n.c, reason: `sku ${n.a}-RED already belongs to product ${n.a}` }]);
      expect(await tx.product.findUnique({ where: { code: n.c } })).toBeNull();
      expect(objects.size).toBe(stored);
      expect((await tx.variant.findUniqueOrThrow({ where: { sku: `${n.a}-RED` } })).productId).toBe(
        (await tx.product.findUniqueOrThrow({ where: { code: n.a } })).id,
      );
    });
  }, LONG);

  it("saves no rows for a product whose picture fails to upload, and carries on with the others", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      const input = plan(n, [], {});
      const boom = {
        ...input,
        products: input.products.map((p) =>
          p.code === n.a ? { ...p, images: [...p.images, { file: "boom.jpg", altText: "x", position: 2, variantSku: null, isTryOn: false }] } : p,
        ),
      };
      const result = await run(boom, tx, storage);
      expect(result.failures).toHaveLength(1);
      expect(result.failures[0]).toMatchObject({ key: n.a });
      expect(result.failures[0]?.reason).toMatch(/could not upload/);
      expect(await tx.product.findUnique({ where: { code: n.a } })).toBeNull();
      expect(result.products.created).toBe(1); // product B was not affected
    });
  }, LONG);

  it("replaces a picture's stored sizes when the original changes, and keeps one set", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      await run(plan(n), tx, storage);
      const before = await tx.productImage.findFirstOrThrow({ where: { product: { code: n.a }, position: 0 } });
      const result = await run(plan(n), tx, storage, { dryRun: false }, "-new-original");
      expect(result.products.updated).toBeGreaterThan(0);
      const after = await tx.productImage.findFirstOrThrow({ where: { product: { code: n.a }, position: 0 } });
      expect(after.id).toBe(before.id);
      expect(after.versionHash).not.toBe(before.versionHash);
      expect(await tx.imageVariation.count({ where: { productImageId: after.id } })).toBe(8);
      expect(await tx.imageVariation.count({ where: { objectKey: { startsWith: before.baseKey } } })).toBe(0);
    });
  }, LONG);

  it("mirrors the file: a dropped picture and a dropped collection are removed", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      await run(plan(n), tx, storage);
      const fewer = plan(n, [], { collections: `${n.collection}|Another ${n.collection}` });
      const trimmed = { ...fewer, products: fewer.products.map((p) => (p.code === n.a ? { ...p, images: p.images.slice(0, 1) } : p)) };
      await run(trimmed, tx, storage);
      expect(await tx.productImage.count({ where: { product: { code: n.a } } })).toBe(1);
      expect(await tx.collectionProduct.count({ where: { product: { code: n.a } } })).toBe(2);

      await run(plan(n), tx, storage);
      expect(await tx.collectionProduct.count({ where: { product: { code: n.a } } })).toBe(1);
    });
  }, LONG);

  it("does not republish a product a manager withdrew", async () => {
    const n = names();
    const { storage } = memoryStorage();
    await inRollback(async (tx) => {
      await run(plan(n), tx, storage);
      await tx.product.update({ where: { code: n.a }, data: { status: "UNPUBLISHED" } });
      await run(plan(n), tx, storage);
      expect((await tx.product.findUniqueOrThrow({ where: { code: n.a } })).status).toBe("UNPUBLISHED");
    });
  }, LONG);

  it("a dry run reports what would happen and writes nothing", async () => {
    const n = names();
    const { storage, objects } = memoryStorage();
    const real: ImportDeps = {
      runTx: (work, timeoutMs) => getDb().$transaction(work, { maxWait: 15_000, timeout: timeoutMs ?? LONG }),
      storage,
      now: () => new Date(),
    };
    const input = plan(n);
    const summary = await runImport(input, assetsFor(input), real, { dryRun: true });
    expect(summary.products).toEqual({ created: 2, updated: 0, unchanged: 0 });
    expect(summary.weavers.created).toBe(1);
    expect(objects.size).toBe(0);
    expect(await getDb().product.count({ where: { code: { in: [n.a, n.b] } } })).toBe(0);
    expect(await getDb().weaver.count({ where: { code: n.weaver } })).toBe(0);
  }, LONG);
});

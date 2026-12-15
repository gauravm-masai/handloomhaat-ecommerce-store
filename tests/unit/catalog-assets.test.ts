// The multi-batch loader and picture checks, on small synthetic batches made
// with the real image processor.

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { validateCatalogue } from "@/modules/catalog/import/validate";
import { productRow, weaverRow } from "../support/catalog-csv";
import { writeBatch } from "../support/catalog-batches";

const roots: string[] = [];
afterAll(async () => {
  await Promise.all(roots.map((r) => rm(r, { recursive: true, force: true })));
});

const product = (code: string, over: Record<string, string> = {}) =>
  productRow({
    product_code: code,
    sku: `${code}-A`,
    name: `Saree ${code}`,
    image_files: `${code}-front-1920.jpg|${code}-detail-1920.jpg`,
    image_alt_texts: "Front|Detail",
    try_on_image_file: `${code}-front-1920.jpg`,
    ...over,
  });

const weaver = weaverRow({ portfolio_image_files: "WT1-a.jpg", portfolio_alt_texts: "A loom", portfolio_captions: "" });

async function setup(build?: (root: string) => Promise<void>) {
  const root = await mkdtemp(path.join(tmpdir(), "catalog-batches-"));
  roots.push(root);
  await writeBatch(root, { name: "batch-1", products: [product("PA1")], weavers: [weaver] });
  await writeBatch(root, {
    name: "batch-2",
    products: [product("PB1", { try_on_allowed: "no", try_on_image_file: "" })],
    references: [{ weaver_code: "WT1", name: weaver.name!, state: weaver.state! }],
  });
  await build?.(root);
  return root;
}

const reasons = (v: Awaited<ReturnType<typeof validateCatalogue>>) => v.plan.rejections.map((r) => `${r.key}: ${r.reason}`).join(" | ");

describe("catalogue batches", () => {
  let good: Awaited<ReturnType<typeof validateCatalogue>>;
  beforeAll(async () => {
    good = await validateCatalogue(await setup());
  }, 60_000);

  it("finds the batch folders by itself and reads each one's files", () => {
    expect(good.source.batches.map((b) => b.name)).toEqual(["batch-1", "batch-2"]);
    expect(good.source.masterBatch?.name).toBe("batch-1");
    expect(good.fatal).toEqual([]);
    expect(good.plan.rejections).toEqual([]);
  });

  it("counts products, SKUs, pictures and stored sizes from the files", () => {
    expect(good.plan.products.map((p) => p.code)).toEqual(["PA1", "PB1"]);
    expect(good.assets.stats.productImages).toBe(4);
    expect(good.assets.stats.webpVariations).toBe(28); // 4 pictures × 7 sizes
    expect(good.assets.stats.tryOnVariations).toBe(1); // only PA1's front
    expect(good.assets.stats.portfolioImages).toBe(1);
  });

  it("keeps the manifest's folder and version hash, and records the source size", () => {
    const asset = good.assets.byProduct.get("PA1")!.get("PA1-front-1920.jpg")!;
    expect(asset.prepared.baseKey).toMatch(/^products\/PA1\/PA1-front-1920\/[0-9a-f]{24}$/);
    expect(asset.prepared.masterKey).toBe(`${asset.prepared.baseKey}/master.jpg`);
    expect(asset.role).toBe("FRONT");
    expect(asset.enlarged).toBe(true);
    expect([asset.sourceWidth, asset.sourceHeight]).toEqual([1120, 1400]);
  });

  it("warns that the pictures were enlarged", () => {
    expect(good.warnings.join(" ")).toMatch(/enlarged from a smaller source/);
  });
});

describe("catalogue batch problems", () => {
  it("reports a stored size whose checksum no longer matches the manifest", async () => {
    const root = await setup(async (r) => {
      const manifest = (await readFile(path.join(r, "batch-1/all-views/manifest.csv"), "utf8")).split("\n");
      const row = manifest[1]!.split(",");
      await writeFile(path.join(r, "batch-1/all-views", row[5]!), "not the same bytes");
    });
    const v = await validateCatalogue(root);
    expect(v.plan.rejectedProducts).toContain("PA1");
    expect(reasons(v)).toMatch(/(checksum does not match the manifest|file is missing or is not a readable image)/);
  }, 60_000);

  it("reports a baseline picture that does not match the audit checksum", async () => {
    const root = await setup(async (r) => {
      await writeFile(path.join(r, "batch-2/images/PB1-detail-1920.jpg"), Buffer.from("changed"));
    });
    const v = await validateCatalogue(root);
    expect(v.plan.rejectedProducts).toEqual(["PB1"]);
    expect(v.plan.products.map((p) => p.code)).toEqual(["PA1"]);
  }, 60_000);

  it("reports a missing stored size", async () => {
    const root = await setup(async (r) => {
      const file = path.join(r, "batch-2/all-views/manifest.csv");
      const lines = (await readFile(file, "utf8")).split("\n").filter((l) => !l.includes(",zoom,"));
      await writeFile(file, lines.join("\n"));
    });
    const v = await validateCatalogue(root);
    expect(reasons(v)).toMatch(/manifest has no zoom size/);
  }, 60_000);

  it("reports a try-on picture with no try-on file", async () => {
    const root = await setup(async (r) => {
      const file = path.join(r, "batch-1/all-views/manifest.csv");
      const lines = (await readFile(file, "utf8")).split("\n").filter((l) => !l.includes(",try-on,"));
      await writeFile(file, lines.join("\n"));
    });
    const v = await validateCatalogue(root);
    expect(reasons(v)).toMatch(/designated for try-on but the manifest has no try-on file/);
  }, 60_000);

  it("rejects the same product code in two batches", async () => {
    const root = await setup(async (r) => {
      await writeBatch(r, { name: "batch-3", products: [product("PA1", { sku: "PA1-B" })], references: [] });
    });
    const v = await validateCatalogue(root);
    expect(v.plan.products.map((p) => p.code)).not.toContain("PA1");
    expect(reasons(v)).toMatch(/PA1/);
  }, 60_000);

  it("rejects a weaver reference that disagrees with the master list", async () => {
    const root = await setup(async (r) => {
      await writeFile(path.join(r, "batch-2/weaver-references.csv"), `weaver_code,name,state\n"WT1","Somebody Else","${weaver.state}"\n`);
    });
    const v = await validateCatalogue(root);
    expect(reasons(v)).toMatch(/Somebody Else/);
  }, 60_000);

  it("stops when no batch holds the master weaver list", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "catalog-batches-"));
    roots.push(root);
    await writeBatch(root, { name: "batch-1", products: [product("PA1")] });
    const v = await validateCatalogue(root);
    expect(v.fatal.join(" ")).toMatch(/no batch has weavers.csv/);
  }, 60_000);
});

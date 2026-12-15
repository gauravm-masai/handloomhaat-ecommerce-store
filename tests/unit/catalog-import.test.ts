import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { PRODUCT_COLUMNS } from "@/modules/catalog/import/columns";
import { readCsv } from "@/modules/catalog/import/csv";
import { checkImages, createFolderImages } from "@/modules/catalog/import/images";
import { rupeesToPaise, toQuarterInches } from "@/modules/catalog/import/numbers";
import { buildPlan } from "@/modules/catalog/import/plan";
import { slugify } from "@/modules/catalog/import/slug";
import { productRow, productsCsv, toCsv, weaverRow, weaversCsv } from "../support/catalog-csv";

const plan = (products: Record<string, string>[], weavers = [weaverRow()]) =>
  buildPlan(productsCsv(products), weaversCsv(weavers));

const reasons = (p: ReturnType<typeof plan>) => p.rejections.map((r) => `${r.row}:${r.reason}`).join(" | ");

describe("rupeesToPaise", () => {
  it("converts exactly, with no floating point", () => {
    expect(rupeesToPaise("4250")).toBe(425_000n);
    expect(rupeesToPaise("4250.5")).toBe(425_050n);
    expect(rupeesToPaise("4250.05")).toBe(425_005n);
    expect(rupeesToPaise("0.01")).toBe(1n);
  });
  it.each(["0", "0.00", "-5", "1,500", "₹500", "12.345", "", "abc", "1e3"])("refuses %j", (text) => {
    expect(rupeesToPaise(text)).toBeNull();
  });
});

describe("toQuarterInches", () => {
  it("accepts steps of 0.25", () => {
    expect(toQuarterInches("36")).toBe(144);
    expect(toQuarterInches("13.5")).toBe(54);
    expect(toQuarterInches("13.25")).toBe(53);
    expect(toQuarterInches("13.75")).toBe(55);
  });
  it.each(["13.3", "0", "-1", "x", "13.125"])("refuses %j", (text) => {
    expect(toQuarterInches(text)).toBeNull();
  });
});

describe("slugify", () => {
  it("makes page addresses", () => {
    expect(slugify("Men > Kurtas")).toBe("men-kurtas");
    expect(slugify("Saris & Café")).toBe("saris-and-cafe");
  });
});

describe("readCsv", () => {
  it("rejects a wrong header", () => {
    const result = readCsv("product_code,sku,pricee\n1,2,3", PRODUCT_COLUMNS);
    expect(result.fatal).toMatch(/missing columns/);
    expect(result.fatal).toMatch(/unknown columns: pricee/);
  });
  it("reports a row with the wrong number of columns, with its row number", () => {
    const text = toCsv(PRODUCT_COLUMNS, [productRow()]) + "\nPT2,short";
    const result = readCsv(text, PRODUCT_COLUMNS);
    expect(result.rows).toHaveLength(1);
    expect(result.badRows[0]).toMatchObject({ row: 3, key: "PT2" });
  });
  it("keeps commas and quotes inside quoted cells", () => {
    const result = readCsv(toCsv(PRODUCT_COLUMNS, [productRow({ description: 'A "fine", soft saree' })]), PRODUCT_COLUMNS);
    expect(result.rows[0]?.cells.description).toBe('A "fine", soft saree');
  });
});

describe("buildPlan: a good product", () => {
  it("plans weaver, product, variant, images and stitching options", () => {
    const p = plan([productRow()]);
    expect(p.rejections).toEqual([]);
    const product = p.products[0];
    expect(product).toMatchObject({
      code: "PT1",
      categoryPath: ["Test Sarees", "Test Silk"],
      collections: ["Test Edit", "Test Picks"],
      stitchingAllowed: true,
      stitchingOptions: { designs: ["Classic"], necklines: ["Round", "Boat"], sleeves: ["Sleeveless", "Short"], linings: ["Cotton"] },
    });
    expect(product?.variants[0]?.pricePaise).toBe(1_850_000n);
    expect(product?.images.map((i) => [i.file, i.position, i.isTryOn, i.variantSku])).toEqual([
      ["pt1-1.jpg", 0, true, null],
      ["pt1-2.jpg", 1, false, null],
    ]);
    expect(p.weavers[0]?.portfolio).toEqual([{ file: "wt1-1.jpg", altText: "A loom", caption: "On the loom" }]);
  });

  it("makes rows with the same product code one product with several variants", () => {
    const p = plan([
      productRow({ sku: "PT1-S", size: "S" }),
      productRow({ sku: "PT1-M", size: "M", size_bust_in: "36", size_waist_in: "30.25" }),
    ]);
    expect(p.rejections).toEqual([]);
    expect(p.products).toHaveLength(1);
    expect(p.products[0]?.variants.map((v) => v.sku)).toEqual(["PT1-S", "PT1-M"]);
    expect(p.products[0]?.variants[1]?.measurements).toEqual({ bust: 144, waist: 121 });
    // The same two pictures on every row belong to the whole product.
    expect(p.products[0]?.images.every((i) => i.variantSku === null)).toBe(true);
  });

  it("gives a picture listed on one colour only to that colour", () => {
    const p = plan([
      productRow({ sku: "PT1-RED", colour: "Red", image_files: "pt1-1.jpg|pt1-red.jpg", image_alt_texts: "" }),
      productRow({ sku: "PT1-BLUE", colour: "Blue", image_files: "pt1-1.jpg|pt1-blue.jpg", image_alt_texts: "" }),
    ]);
    expect(p.rejections).toEqual([]);
    const byFile = Object.fromEntries(p.products[0]?.images.map((i) => [i.file, i.variantSku]) ?? []);
    expect(byFile).toEqual({ "pt1-1.jpg": null, "pt1-red.jpg": "PT1-RED", "pt1-blue.jpg": "PT1-BLUE" });
  });

  it("writes alt text from the name and colour when it is left blank", () => {
    const p = plan([productRow({ image_alt_texts: "" })]);
    expect(p.products[0]?.images[0]?.altText).toBe("Test Kanjeevaram Saree, Red (image 1)");
  });
});

describe("buildPlan: rows that must be rejected", () => {
  it.each([
    ["price of zero", { price_inr: "0" }, /price_inr/],
    ["price with a comma", { price_inr: "18,500" }, /price_inr/],
    ["missing weave", { weave: "" }, /weave: is required/],
    ["missing fabric", { fabric: "" }, /fabric: is required/],
    ["unknown weaver", { weaver_code: "NOPE" }, /NOPE is not in weavers.csv/],
    ["bad yes/no", { member_only: "maybe" }, /member_only: must be yes or no/],
    ["path in an image name", { image_files: "../secret.jpg", image_alt_texts: "" }, /file names may only use/],
    ["alt text count mismatch", { image_alt_texts: "Only one" }, /1 texts for 2 images/],
    ["try-on picture not in the gallery", { try_on_image_file: "other.jpg" }, /must also be listed in image_files/],
    ["try-on allowed without a picture", { try_on_image_file: "" }, /try_on_image_file: needed/],
    ["stitching without options", { stitch_necklines: "" }, /stitch_necklines: needed/],
    ["empty category part", { category: "Sarees >" }, /category/],
    ["bad measurement", { size_bust_in: "36.3" }, /size_bust_in/],
    ["bad SKU characters", { sku: "has space" }, /sku/],
  ])("%s", (_name, override, message) => {
    const p = plan([productRow(override)]);
    expect(p.products).toEqual([]);
    expect(p.rejectedProducts).toEqual(["PT1"]);
    expect(reasons(p)).toMatch(message);
  });

  it("does not load a product if any one of its rows fails", () => {
    const p = plan([
      productRow({ sku: "PT1-S", size: "S" }),
      productRow({ sku: "PT1-M", size: "M", price_inr: "0" }),
    ]);
    expect(p.products).toEqual([]);
    expect(p.rejections).toHaveLength(1);
    expect(p.rejections[0]).toMatchObject({ row: 3, key: "PT1" });
  });

  it("reports a repeated SKU and a repeated colour and size", () => {
    const sku = plan([productRow({ sku: "A", size: "S" }), productRow({ sku: "A", size: "M" })]);
    expect(reasons(sku)).toMatch(/sku: A is repeated, first used on row 2/);
    const combo = plan([productRow({ sku: "A", size: "S" }), productRow({ sku: "B", size: "S" })]);
    expect(reasons(combo)).toMatch(/colour and size repeat row 2/);
  });

  it("rejects a SKU repeated across two products and keeps the first product", () => {
    const p = plan([productRow(), productRow({ product_code: "PT2", name: "Second" })]);
    expect(p.products.map((x) => x.code)).toEqual(["PT1"]);
    expect(p.rejectedProducts).toEqual(["PT2"]);
  });

  it("requires product-level columns to match across rows", () => {
    const p = plan([
      productRow({ sku: "A", size: "S" }),
      productRow({ sku: "B", size: "M", weave: "Banarasi" }),
    ]);
    expect(reasons(p)).toMatch(/weave: differs from row 2/);
  });

  it("refuses a picture shared by two colours only", () => {
    const p = plan([
      productRow({ sku: "R", colour: "Red", image_files: "a.jpg|shared.jpg", image_alt_texts: "", try_on_image_file: "a.jpg" }),
      productRow({ sku: "B", colour: "Blue", image_files: "a.jpg|shared.jpg", image_alt_texts: "", try_on_image_file: "a.jpg" }),
      productRow({ sku: "G", colour: "Green", image_files: "a.jpg|g.jpg", image_alt_texts: "", try_on_image_file: "a.jpg" }),
    ]);
    expect(reasons(p)).toMatch(/shared.jpg is on rows of different colours/);
  });

  it("does not load a product if one of its rows could not be read, and says which", () => {
    const text = toCsv(PRODUCT_COLUMNS, [productRow({ sku: "A", size: "S" })]) + "\nPT1,B";
    const p = buildPlan(readCsv(text, PRODUCT_COLUMNS), weaversCsv([weaverRow()]));
    expect(p.products).toEqual([]);
    expect(reasons(p)).toMatch(/3:has 2 columns/);
  });

  it("rejects a product whose weaver row failed", () => {
    const p = plan([productRow()], [weaverRow({ story: "" })]);
    expect(p.weavers).toEqual([]);
    expect(p.rejectedWeavers).toEqual(["WT1"]);
    expect(reasons(p)).toMatch(/WT1 failed its checks/);
  });

  it("rejects a repeated weaver code and a portfolio with missing alt text", () => {
    const repeated = plan([productRow()], [weaverRow(), weaverRow({ name: "Other" })]);
    expect(repeated.weavers).toHaveLength(1);
    expect(reasons(repeated)).toMatch(/weaver_code is repeated, first used on row 2/);
    const alt = plan([productRow()], [weaverRow({ portfolio_alt_texts: "" })]);
    expect(reasons(alt)).toMatch(/portfolio_alt_texts: 0 texts for 1 images/);
  });
});

describe("images", () => {
  let folder: string | undefined;
  afterAll(async () => {
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  async function setup() {
    folder = await mkdtemp(path.join(tmpdir(), "catalog-test-"));
    const jpeg = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#a33" } }).jpeg().toBuffer();
    const png = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#33a" } }).png().toBuffer();
    const tiny = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#333" } }).jpeg().toBuffer();
    await writeFile(path.join(folder, "ok.jpg"), jpeg);
    await writeFile(path.join(folder, "liar.jpg"), png); // a PNG named .jpg
    await writeFile(path.join(folder, "junk.jpg"), "not a picture");
    await writeFile(path.join(folder, "tiny.jpg"), tiny);
    await writeFile(path.join(folder, "huge.jpg"), Buffer.concat([jpeg, Buffer.alloc(3 * 1024 * 1024)]));
    return createFolderImages(folder);
  }

  it("measures the real picture, not the file name", async () => {
    const images = await setup();
    expect(await images.inspect("ok.jpg")).toEqual({ ok: true, contentType: "image/jpeg" });
    expect(await images.inspect("missing.jpg")).toMatchObject({ ok: false, reason: expect.stringMatching(/not found/) });
    expect(await images.inspect("junk.jpg")).toMatchObject({ ok: false, reason: expect.stringMatching(/not a readable image/) });
    expect(await images.inspect("liar.jpg")).toMatchObject({ ok: false, reason: expect.stringMatching(/picture is png/) });
    expect(await images.inspect("tiny.jpg")).toMatchObject({ ok: false, reason: expect.stringMatching(/pixels/) });
    expect(await images.inspect("huge.jpg")).toMatchObject({ ok: false });
  });

  it("drops a product with a missing picture and reports the file", async () => {
    const images = await setup();
    const good = productRow({ image_files: "ok.jpg", image_alt_texts: "", try_on_image_file: "ok.jpg" });
    const bad = productRow({ product_code: "PT2", sku: "PT2-A", image_files: "gone.jpg", image_alt_texts: "", try_on_image_file: "gone.jpg" });
    const checked = await checkImages(
      plan([good, bad], [weaverRow({ portfolio_image_files: "ok.jpg", portfolio_alt_texts: "x", portfolio_captions: "" })]),
      images,
    );
    expect(checked.products.map((p) => p.code)).toEqual(["PT1"]);
    expect(checked.rejectedProducts).toEqual(["PT2"]);
    expect(reasons(checked)).toMatch(/gone.jpg not found in the images folder/);
  });

  it("drops a weaver with a bad portfolio picture and the products that depend on it", async () => {
    const images = await setup();
    const checked = await checkImages(
      plan([productRow({ image_files: "ok.jpg", image_alt_texts: "", try_on_image_file: "ok.jpg" })], [
        weaverRow({ portfolio_image_files: "junk.jpg" }),
      ]),
      images,
    );
    expect(checked.weavers).toEqual([]);
    expect(checked.products).toEqual([]);
    expect(checked.rejectedWeavers).toEqual(["WT1"]);
  });
});

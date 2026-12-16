// Catalog management and the owner's import working on the same records (J09). Imports
// fictional products with pictures made up in memory, edits them as staff, imports again,
// and removes everything. The last check only reads the real catalogue.
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { buildPlan } from "@/modules/catalog/import/plan";
import { runImport } from "@/modules/catalog/import/run";
import { addProductImage, getEditorOptions, getProductForEdit, saveProduct, type EditorProduct } from "@/modules/catalog/staff/editor";
import { productSchema, PASSPORT_FIELDS, TEXT_FIELDS, type ProductInput } from "@/modules/catalog/staff/editor-rules";
import { stitchingProblem } from "@/modules/catalog/staff/personalisation-rules";
import { listProducts } from "@/modules/catalog/staff/products";
import { setPublished } from "@/modules/catalog/staff/publish";
import { removeCategory, removeCollection, saveCategory, saveCollection } from "@/modules/catalog/staff/taxonomy";
import { listVariants } from "@/modules/catalog/staff/variants";
import { variantProblem } from "@/modules/catalog/staff/variant-rules";
import { productRow, productsCsv, weaverRow, weaversCsv } from "../support/catalog-csv";
import { assetsFor, memoryStorage } from "../support/import-fixtures";
import { purgeStaff } from "../support/staff";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 180_000, hookTimeout: 120_000 });

const db = getDb();
const u = randomUUID().slice(0, 8);
const marker = `staffimp${u}`;
const n = { weaver: `WT${u}`, a: `IT${u}A`, b: `IT${u}B`, category: `It${u} Sarees > It${u} Silk`, collection: `It${u} Edit` };
const { storage } = memoryStorage();
let catalog = "";
let support = "";
let made = "";

async function actor(who: string, roleCode: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name: who, email: `${who}.${marker}@staff-test.invalid` }, select: { id: true } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  return user.id;
}

/** The owner's import of two fictional sarees. Their SKUs use lower case and a dot, which the file checks allow. */
async function ownerImport(price = "18500") {
  const base = { weaver_code: n.weaver, category: n.category, collections: n.collection, price_inr: price };
  const beta = { ...base, product_code: n.b, name: `Beta ${n.b}`, image_files: `${n.b}-1.jpg`, image_alt_texts: "Front", try_on_image_file: `${n.b}-1.jpg`, size_bust_in: "36" };
  const plan = buildPlan(
    productsCsv([
      productRow({ ...base, product_code: n.a, sku: `${n.a}-red.1`, name: `Alpha ${n.a}`, image_files: `${n.a}-1.jpg|${n.a}-2.jpg`, try_on_image_file: `${n.a}-1.jpg` }),
      productRow({ ...beta, sku: `${n.b}-s`, size: "S" }),
      productRow({ ...beta, sku: `${n.b}-m`, size: "M" }),
    ]),
    weaversCsv([weaverRow({ weaver_code: n.weaver, name: `Weaver ${n.weaver}`, portfolio_image_files: `${n.weaver}-1.jpg` })]),
  );
  expect(plan.rejections).toEqual([]);
  const summary = await runImport(plan, assetsFor(plan), { runTx: (work) => db.$transaction(work, { maxWait: 15_000, timeout: 60_000 }), storage, now: () => new Date() }, { dryRun: false });
  expect(summary.failures).toEqual([]);
  return summary;
}

const record = (code: string) =>
  db.product.findUniqueOrThrow({ where: { code }, include: { variants: { orderBy: { sku: "asc" } }, images: { orderBy: { position: "asc" } }, collections: true } });

/** What the editor sends when it saves a product as loaded. */
const asSent = (p: EditorProduct): ProductInput => ({
  ...(Object.fromEntries([...TEXT_FIELDS, ...PASSPORT_FIELDS, "description" as const].map((k) => [k, p[k]])) as Record<(typeof TEXT_FIELDS)[number] | (typeof PASSPORT_FIELDS)[number] | "description", string>),
  name: p.name,
  categoryId: p.categoryId,
  collectionIds: p.collectionIds,
  tryOnAllowed: p.tryOnAllowed,
  images: p.images.map((i) => ({ id: i.id, altText: i.altText, variantKey: i.variantId })),
  variants: p.variants.map((v) => ({ ...v, key: v.id, price: v.price ?? "" })),
  personalisation: p.personalisation,
  coverId: p.images.find((i) => i.isCover)?.id ?? null,
  tryOnImageId: p.images.find((i) => i.isTryOn)?.id ?? null,
});
const open = async (code: string) => (await getProductForEdit(catalog, (await record(code)).id))!;
const save = (p: EditorProduct, over: Partial<ProductInput> = {}) => saveProduct(catalog, p.id, p.version, { ...asSent(p), ...over });

beforeAll(async () => {
  await seedRoles(db);
  catalog = await actor("catalog", ROLE_CODES.catalog);
  support = await actor("support", ROLE_CODES.humanSupport);
  await ownerImport();
});

afterAll(async () => {
  const products = { OR: [{ code: { in: [n.a, n.b] } }, ...(made ? [{ id: made }] : [])] };
  await db.productImage.deleteMany({ where: { product: products } });
  await db.variant.deleteMany({ where: { product: products } });
  await db.collectionProduct.deleteMany({ where: { product: products } });
  await db.product.deleteMany({ where: products });
  await db.portfolioItem.deleteMany({ where: { weaver: { code: n.weaver } } });
  await db.weaver.deleteMany({ where: { code: n.weaver } });
  await db.collection.deleteMany({ where: { name: { contains: u } } });
  await db.category.deleteMany({ where: { name: { contains: u }, parentId: { not: null } } });
  await db.category.deleteMany({ where: { name: { contains: u } } });
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("imported records in catalog management", () => {
  it("saves an imported product without losing anything, so the next import finds no change", async () => {
    for (const code of [n.a, n.b]) {
      const before = await record(code);
      expect(await save(await open(code))).toMatchObject({ ok: true });
      const after = await record(code);
      // Saving touches the timestamps and the version; nothing else may differ.
      const content = (p: typeof after) => JSON.stringify(p, (key, v: unknown) => (key === "updatedAt" || key === "version" ? undefined : typeof v === "bigint" ? String(v) : v), 1);
      expect(content(after)).toBe(content(before));
    }
    expect((await ownerImport()).products).toEqual({ created: 0, updated: 0, unchanged: 2 });
  });

  it("refuses an editor left open across a price-only import", async () => {
    const stale = await open(n.a);
    expect((await ownerImport("19000")).variants.updated).toBe(3);
    expect(await save(stale)).toEqual({ ok: false, problem: "conflict", missing: undefined });
    expect((await record(n.a)).variants[0]?.pricePaise).toBe(1_900_000n);
  });

  it("keeps codes, SKUs and page addresses when the owner imports over staff changes", async () => {
    const first = await record(n.a);
    const sizes = await record(n.b);
    const alpha = await open(n.a);
    const added = { key: "new", id: null, sku: `${n.a}-blue`, colour: "Blue", size: "", price: "21000", active: true };
    expect(await save(alpha, { name: `Renamed ${n.a}`, variants: [...asSent(alpha).variants!.map((v) => ({ ...v, price: "25000" })), added] })).toMatchObject({ ok: true });
    const beta = await open(n.b);
    expect(await save(beta, { variants: asSent(beta).variants!.map((v) => ({ ...v, active: v.size !== "M" })) })).toMatchObject({ ok: true });
    expect(await setPublished(catalog, alpha.id, (await record(n.a)).version, false)).toMatchObject({ ok: true });
    const created = await saveProduct(catalog, null, 0, { ...asSent(alpha), name: `Staff piece ${u}`, categoryId: null, collectionIds: [], images: [], variants: [], personalisation: undefined, tryOnAllowed: false, coverId: null, tryOnImageId: null });
    expect(created).toMatchObject({ ok: true });
    made = created.ok ? created.id : "";
    const staffPiece = await db.product.findUniqueOrThrow({ where: { id: made } });

    expect((await ownerImport("19000")).products.created).toBe(0);

    const after = await record(n.a);
    expect([after.id, after.code, after.slug]).toEqual([first.id, first.code, first.slug]);
    // The file wins for what it holds; what staff added, and the withdrawal, stay.
    expect(after.name).toBe(`Alpha ${n.a}`);
    expect(after.status).toBe("UNPUBLISHED");
    expect(after.variants.map((v) => [v.sku, v.pricePaise])).toEqual([[`${n.a}-BLUE`.toUpperCase(), 2_100_000n], [`${n.a}-red.1`, 1_900_000n]]);
    expect(after.variants.find((v) => v.sku === `${n.a}-red.1`)?.id).toBe(first.variants[0]?.id);
    const betaAfter = await record(n.b);
    expect(betaAfter.variants.map((v) => [v.id, v.sku, v.active])).toEqual(sizes.variants.map((v) => [v.id, v.sku, v.size !== "M"]));
    expect(await db.product.findUniqueOrThrow({ where: { id: made } })).toEqual(staffPiece);
    expect(await db.product.count({ where: { code: { in: [n.a, n.b] } } })).toBe(2);
  });

  it("applies a repeated submission only once", async () => {
    const beta = await open(n.b);
    const twice = await Promise.all([save(beta), save(beta)]);
    expect(twice.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(twice.find((r) => !r.ok)).toMatchObject({ problem: "conflict" });
    const version = (await record(n.b)).version;
    const withdrawals = await Promise.all([setPublished(catalog, beta.id, version, false), setPublished(catalog, beta.id, version, false)]);
    expect(withdrawals.filter((r) => r.ok)).toHaveLength(1);
    expect((await record(n.b)).version).toBe(version + 1);
  });

  it("refuses every catalog call made directly without the permission", async () => {
    const beta = await record(n.b);
    const category = beta.categoryId!;
    const collection = beta.collections[0]!.collectionId;
    // A whole, valid save, so only the permission stands in its way.
    const whole = asSent((await getProductForEdit(catalog, beta.id))!);
    const calls: Record<string, () => Promise<unknown>> = {
      listProducts: () => listProducts(support, {}),
      listVariants: () => listVariants(support, {}),
      getEditorOptions: () => getEditorOptions(support),
      getProductForEdit: () => getProductForEdit(support, beta.id),
      saveProduct: () => saveProduct(support, beta.id, beta.version, whole),
      addProductImage: () => addProductImage(support, beta.id, beta.version, Buffer.from("x"), () => storage),
      setPublished: () => setPublished(support, beta.id, beta.version, true),
      saveCategory: () => saveCategory(support, category, { name: "Taken over", parentId: null, productIds: [] }),
      removeCategory: () => removeCategory(support, category, null),
      saveCollection: () => saveCollection(support, collection, { name: "Taken over", productIds: [] }),
      removeCollection: () => removeCollection(support, collection),
    };
    for (const [name, call] of Object.entries(calls)) {
      await expect(call(), name).rejects.toThrow();
    }
    expect(await record(n.b)).toEqual(beta);
  });

  it("can open and save every product already in the catalogue", async () => {
    const products = await db.product.findMany({ where: { code: { startsWith: "HH-" }, NOT: { code: { contains: "TEST" } } }, select: { id: true, code: true } });
    const stuck: string[] = [];
    for (const { id, code } of products) {
      const p = (await getProductForEdit(catalog, id))!;
      const sent = productSchema.safeParse(asSent(p));
      const problem = !sent.success
        ? sent.error.issues[0]?.path.join(".")
        : p.showPrices && sent.data.variants?.length
          ? variantProblem(sent.data.variants)?.problem
          : stitchingProblem(sent.data.personalisation!, p.productType)?.problem;
      if (problem) stuck.push(`${code}: ${problem}`);
    }
    expect(products.length).toBeGreaterThanOrEqual(150);
    expect(stuck).toEqual([]);
  });
});

// The product editor against the development database. Pictures go to a stand-in for
// storage, so nothing is uploaded. Its fictional staff and products are removed afterwards.
import { existsSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { addProductImage, getProductForEdit, saveProduct } from "@/modules/catalog/staff/editor";
import type { ProductInput } from "@/modules/catalog/staff/editor-rules";
import type { MediaStorage } from "@/modules/media/storage";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const marker = `staffeditor${stamp}`;
const name = `Editor test piece ${stamp}`;
let catalog = "";
let marketing = "";
let id = "";

const storage = () => ({ list: async () => [], upload: async () => {} }) as unknown as MediaStorage;
const photo = (red: number, width = 800, height = 1000) =>
  sharp({ create: { width, height, channels: 3, background: { r: red, g: 40, b: 40 } } }).jpeg().toBuffer();

async function actor(who: string, roleCode: string) {
  const user = await db.staffUser.create({ data: { name: who, email: `${who}.${marker}@staff-test.invalid` }, select: { id: true } });
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  await db.staffRole.create({ data: { staffUserId: user.id, roleId: role.id } });
  return user.id;
}

/** The product as the editor would send it back, with changes. */
async function form(change: Partial<ProductInput> = {}) {
  const p = (await getProductForEdit(catalog, id))!;
  const input: ProductInput = {
    ...p,
    variants: undefined,
    images: p.images.map((i) => ({ id: i.id, altText: i.altText })),
    coverId: p.images.find((i) => i.isCover)?.id ?? null,
    tryOnImageId: p.images.find((i) => i.isTryOn)?.id ?? null,
    ...change,
  };
  return { version: p.version, input };
}
const save = async (change: Partial<ProductInput>) => {
  const { version, input } = await form(change);
  return saveProduct(catalog, id, version, input);
};

beforeAll(async () => {
  await seedRoles(db);
  catalog = await actor("catalog", ROLE_CODES.catalog);
  marketing = await actor("marketing", ROLE_CODES.marketing);
});

afterAll(async () => {
  await db.product.deleteMany({ where: { name: { contains: String(stamp) } } });
  await purgeStaff(db, marker);
  await db.$disconnect();
});

describe("product editor", () => {
  it("saves a draft with only a name, and only for someone who may edit", async () => {
    const empty: ProductInput = {
      name, categoryId: null, productType: "", description: "", weave: "", fabric: "", state: "", region: "", craft: "", occasion: "",
      technique: "", materials: "", dimensions: "", specifications: "", process: "", care: "",
      collectionIds: [], images: [], coverId: null, tryOnAllowed: false, tryOnImageId: null,
    };
    await expect(saveProduct(marketing, null, 0, empty)).rejects.toThrow(AccessDenied);
    const made = await saveProduct(catalog, null, 0, empty);
    expect(made).toMatchObject({ ok: true, version: 1 });
    if (made.ok) id = made.id;
    expect(await getProductForEdit(catalog, id)).toMatchObject({ name, status: "DRAFT", weaver: null, images: [] });
    expect((await getProductForEdit(catalog, id))!.code).toMatch(/^HH-NEW-[0-9A-F]{6}$/);
  });

  it("keeps what was saved and refuses a save made on an older copy", async () => {
    const stale = await form();
    expect(await save({ weave: "Jamdani", materials: "Cotton yarn" })).toMatchObject({ ok: true, version: 2 });
    expect(await getProductForEdit(catalog, id)).toMatchObject({ weave: "Jamdani", materials: "Cotton yarn" });
    expect(await saveProduct(catalog, id, stale.version, { ...stale.input, weave: "Ilkal" })).toMatchObject({ ok: false, problem: "conflict" });
  });

  it("adds photos, and moves the cover and the order independently", async () => {
    let version = (await getProductForEdit(catalog, id))!.version;
    expect(await addProductImage(catalog, id, version, await photo(10, 300, 400), storage)).toMatchObject({ ok: false, problem: "image" });
    expect(await addProductImage(catalog, id, version, Buffer.from("not a picture"), storage)).toMatchObject({ ok: false, problem: "image" });
    const bytes = await photo(120);
    for (const shot of [bytes, await photo(200, 1200, 1500)]) {
      const result = await addProductImage(catalog, id, version, shot, storage);
      expect(result.ok).toBe(true);
      if (result.ok) version = result.version;
    }
    expect(await addProductImage(catalog, id, version, bytes, storage)).toMatchObject({ ok: false, problem: "duplicate" });

    const [first, second] = (await getProductForEdit(catalog, id))!.images;
    const images = [first, second].map((i) => ({ id: i.id, altText: i.altText }));
    // Reorder without touching the cover, then change the cover without touching the order.
    expect(await save({ images: [images[1], images[0]], coverId: first.id })).toMatchObject({ ok: true });
    expect((await getProductForEdit(catalog, id))!.images.map((i) => [i.id, i.isCover])).toEqual([[second.id, false], [first.id, true]]);
    expect(await save({ coverId: second.id })).toMatchObject({ ok: true });
    expect((await getProductForEdit(catalog, id))!.images.map((i) => [i.id, i.isCover])).toEqual([[second.id, true], [first.id, false]]);
  });

  it("asks for a type and a large photo before try-on", async () => {
    const images = (await getProductForEdit(catalog, id))!.images;
    const large = images.find((i) => i.hasTryOnSize)!;
    const small = images.find((i) => !i.hasTryOnSize)!;
    expect(await save({ tryOnAllowed: true, tryOnImageId: large.id, productType: "" })).toMatchObject({ ok: false, problem: "tryon" });
    expect(await save({ tryOnAllowed: true, tryOnImageId: small.id, productType: "Saree" })).toMatchObject({ ok: false, problem: "tryon" });
    expect(await save({ tryOnAllowed: true, tryOnImageId: large.id, productType: "Saree" })).toMatchObject({ ok: true });
  });

  it("will not let a published product lose what publishing needed", async () => {
    const category = await db.category.findFirstOrThrow({ select: { id: true } });
    const weaver = await db.weaver.findFirstOrThrow({ select: { id: true } });
    // With no SKU the store never lists it.
    await db.product.update({ where: { id }, data: { status: "PUBLISHED", categoryId: category.id, weaverId: weaver.id, state: "West Bengal", fabric: "Cotton" } });
    expect(await save({ weave: "", images: [], tryOnAllowed: false })).toEqual({ ok: false, problem: "live", missing: ["Weave", "Cover photo"] });
    expect((await getProductForEdit(catalog, id))!.images).toHaveLength(2);
  });
});

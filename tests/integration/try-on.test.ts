// Virtual try-on against the development database with a fake Gemini: who may
// preview, the five a day, failures that cost nothing, and what is left behind.
// The photo is a plain synthetic picture. It makes its own shoppers and product.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AiUnavailable, type GenerateImage } from "@/modules/ai/gemini";
import { tryOnRemaining } from "@/modules/ai/quota";
import { createPreview, eligibility, getTryOnItem, preparePhoto, setConsent, viewerKey } from "@/modules/tryon/service";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
const slug = `tryon-test-${stamp}`;
const offSlug = `tryon-off-${stamp}`;
let asha = "";
let young = "";
let ben = "";
let categoryId = "";
let weaverId = "";
const productIds: string[] = [];
let photo: Buffer;
let picture = "";
const sent: { prompt: string; images: number }[] = [];
const fake: GenerateImage = async ({ prompt, images }) => {
  sent.push({ prompt, images: images.length });
  return { mimeType: "image/png", data: picture };
};
const garment = async () => ({ mimeType: "image/jpeg", data: "Z2FybWVudA==" });

const run = (customerId: string | null, over: Record<string, string> = {}, generate: GenerateImage = fake, bytes = photo) =>
  createPreview(
    customerId,
    { slug, sku: `${slug}-sku`, customColour: "", requestKey: randomUUID(), viewer: viewerKey(customerId ?? "guest"), consent: "yes", ...over },
    bytes,
    { generate, garment },
  );

const make = async (name: string, born: string) =>
  (await db.customer.create({ data: { email: `${name}.${stamp}@tryon-test.invalid`, name, birthDate: new Date(born) }, select: { id: true } })).id;

async function product(productSlug: string, tryOnAllowed: boolean) {
  const row = await db.product.create({
    data: {
      code: productSlug, slug: productSlug, name: "Try-on Test Saree", status: "PUBLISHED", categoryId, weaverId, weave: "Kanjeevaram", state: "Tamil Nadu", fabric: "Silk", productType: "saree", tryOnAllowed,
      variants: { create: { sku: `${productSlug}-sku`, colour: "Maroon", pricePaise: 500_000n } },
      images: {
        create: {
          identifier: "front", role: "FRONT", altText: "Test saree", isTryOn: true, baseKey: `products/${productSlug}/front`, masterKey: "test", versionHash: "test",
          kinds: ["XL", "TRY_ON"], sourceChecksum: "test", sourceWidth: 1024, sourceHeight: 1280, masterWidth: 1024, masterHeight: 1280, masterBytes: 1, processingVersion: "test",
        },
      },
    },
    select: { id: true },
  });
  productIds.push(row.id);
}

beforeAll(async () => {
  [asha, ben, young] = await Promise.all([make("asha", "1990-01-01"), make("ben", "1990-01-01"), make("young", `${new Date().getUTCFullYear() - 16}-01-01`)]);
  categoryId = (await db.category.create({ data: { slug, name: "Try-on test" }, select: { id: true } })).id;
  weaverId = (await db.weaver.create({ data: { code: slug, slug, name: "Test Weaver", location: "Test", state: "Tamil Nadu", specialities: [], story: "Fictional test weaver." }, select: { id: true } })).id;
  await product(slug, true);
  await product(offSlug, false);
  const plain = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#888888" } });
  photo = await plain(600, 900).jpeg().toBuffer();
  picture = (await plain(300, 400).png().toBuffer()).toString("base64");
  await setConsent(asha, true);
  await setConsent(young, true);
});

afterAll(async () => {
  for (const id of [asha, ben, young]) {
    await purgeShopper(db, id);
    await db.customer.delete({ where: { id } });
  }
  await db.productImage.deleteMany({ where: { productId: { in: productIds } } });
  await db.variant.deleteMany({ where: { productId: { in: productIds } } });
  await db.product.deleteMany({ where: { id: { in: productIds } } });
  await db.weaver.delete({ where: { id: weaverId } });
  await db.category.delete({ where: { id: categoryId } });
  await db.$disconnect();
});

describe("who may try on", () => {
  it("refuses guests, under-18s, missing consent and another account's tab without calling the AI", async () => {
    expect(await eligibility(young)).toBe("underage");
    expect((await run(null)).kind).toBe("signin");
    expect((await run(young)).kind).toBe("underage");
    expect((await run(ben)).kind).toBe("consent");
    expect((await run(asha, { viewer: viewerKey(ben) })).kind).toBe("expired");
    expect((await run(asha, { consent: "no" })).kind).toBe("invalid");
    expect(sent).toHaveLength(0);
  });

  it("refuses a product with try-on switched off, and a file that is not a photo", async () => {
    expect(await getTryOnItem(asha, offSlug)).toBeNull();
    expect((await run(asha, { slug: offSlug, sku: `${offSlug}-sku` })).kind).toBe("ineligible");
    expect((await run(asha, {}, fake, Buffer.from("not a picture"))).kind).toBe("photo");
    expect(await preparePhoto(Buffer.alloc(4 * 1024 * 1024))).toBeNull();
    expect((await tryOnRemaining(asha)).left).toBe(5);
    expect(sent).toHaveLength(0);
  });
});

describe("previews and the daily five", () => {
  it("costs nothing when the AI fails or consent is withdrawn while it works", async () => {
    expect((await run(asha, {}, async () => Promise.reject(new AiUnavailable("down")))).kind).toBe("unavailable");
    const withdrawn = await run(asha, {}, async () => {
      await setConsent(asha, false);
      return { mimeType: "image/png", data: picture };
    });
    expect(withdrawn).toEqual({ kind: "consent" });
    expect((await tryOnRemaining(asha)).left).toBe(5);
    await setConsent(asha, true);
  });

  it("gives exactly five, even when sent together, and refuses a replayed request", async () => {
    const key = randomUUID();
    const first = await run(asha, { requestKey: key });
    expect(first).toMatchObject({ kind: "preview", left: 4, limit: 5 });
    expect((await run(asha, { requestKey: key })).kind).toBe("duplicate");
    const rest = await Promise.all(Array.from({ length: 6 }, () => run(asha)));
    expect(rest.filter((r) => r.kind === "preview")).toHaveLength(4);
    expect(rest.filter((r) => r.kind === "limit")).toHaveLength(2);
    expect(sent).toHaveLength(5);
    expect(sent.every((s) => s.images === 2)).toBe(true);
  });

  it("leaves the shared 20 untouched and stores no picture", async () => {
    expect(await db.aiUsage.count({ where: { customerId: asha, bucket: "SHARED" } })).toBe(0);
    expect(await db.chatMessage.count({ where: { conversation: { customerId: asha } } })).toBe(0);
  });
});

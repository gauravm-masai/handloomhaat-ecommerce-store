// The AI colour preview against the development database with a fake Gemini: who may
// ask, the shared daily allowance, that a used key cannot be replayed, and that a
// failure gives the message back. It makes its own shopper and reads the catalogue.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AiUnavailable, type GenerateImage } from "@/modules/ai/gemini";
import { remainingToday } from "@/modules/ai/quota";
import { createColourPreview } from "@/modules/studio/colour-preview";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
let shopper = "";
let slug = "";
let sku = "";
let colour = "";
let jpeg: { mimeType: string; data: string };
const sent: Parameters<GenerateImage>[0][] = [];
const fake: GenerateImage = async (input) => {
  sent.push(input);
  return jpeg;
};
const photo = async () => jpeg;
const ask = (over: Record<string, unknown> = {}, who: string | null = shopper, generate: GenerateImage = fake) =>
  createColourPreview(who, { slug, sku, shade: "#2a6f6b", requestKey: randomUUID(), ...over }, { generate, photo });
const left = async () => (await remainingToday(shopper)).left;

beforeAll(async () => {
  const product = await db.product.findFirstOrThrow({
    where: { customColourAllowed: true, status: "PUBLISHED", variants: { some: { active: true } }, images: { some: {} } },
    select: { slug: true, variants: { where: { active: true }, take: 1, select: { sku: true, colour: true } } },
  });
  slug = product.slug;
  sku = product.variants[0].sku;
  colour = product.variants[0].colour;
  shopper = (await db.customer.create({ data: { email: `colour.${stamp}@colour-test.invalid`, name: "Colour Tester", birthDate: new Date("1990-01-01"), aiConsentAt: new Date() }, select: { id: true } })).id;
  jpeg = { mimeType: "image/jpeg", data: (await sharp({ create: { width: 300, height: 400, channels: 3, background: "#aa3333" } }).jpeg().toBuffer()).toString("base64") };
});

afterAll(async () => {
  await purgeShopper(db, shopper);
  await db.customer.delete({ where: { id: shopper } });
  await db.$disconnect();
});

describe("the AI colour preview", () => {
  it("refuses guests, and shoppers without the saved AI choice, before calling the AI", async () => {
    expect((await ask({}, null)).kind).toBe("signin");
    await db.customer.update({ where: { id: shopper }, data: { aiConsentAt: null } });
    expect((await ask()).kind).toBe("aiConsent");
    expect(sent).toHaveLength(0);
    await db.customer.update({ where: { id: shopper }, data: { aiConsentAt: new Date() } });
  });

  it("makes one picture, takes one message, stores nothing, and sends only a catalogue photo and words", async () => {
    const before = await left();
    const result = await ask();
    expect(result.kind).toBe("preview");
    expect(await left()).toBe(before - 1);
    expect(sent).toHaveLength(1);
    expect(sent[0].images).toHaveLength(1);
    expect(sent[0].prompt).toContain("#2a6f6b");
  });

  it("refuses a used key, an unknown product, a shade outside the palette and the colour it already has", async () => {
    const key = randomUUID();
    expect((await ask({ requestKey: key })).kind).toBe("preview");
    expect((await ask({ requestKey: key })).kind).toBe("duplicate");
    expect((await ask({ slug: "no-such-product" })).kind).toBe("invalid");
    expect((await ask({ shade: "Not a palette shade" })).kind).toBe("invalid");
    expect((await ask({ shade: colour })).kind).toBe("invalid");
    expect((await ask({ requestKey: "not-a-uuid" })).kind).toBe("invalid");
  });

  it("gives the message back when the AI fails, and says so", async () => {
    const before = await left();
    const failing: GenerateImage = async () => {
      throw new AiUnavailable("down");
    };
    expect((await ask({}, shopper, failing)).kind).toBe("unavailable");
    expect(await left()).toBe(before);
  });

  it("stops at the shared daily allowance", async () => {
    const used = 20 - (await left());
    const key = () => `colour:fill-${randomUUID()}`;
    await db.aiUsage.createMany({ data: Array.from({ length: 20 - used }, () => ({ customerId: shopper, requestKey: key(), bucket: "SHARED" as const, status: "SETTLED" as const, istDate: new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())}T00:00:00Z`) })) });
    const called = sent.length;
    const result = await ask();
    expect(result).toEqual({ kind: "limit", limit: 20 });
    expect(sent).toHaveLength(called);
  });

  it("drops the picture if the AI choice is withdrawn while it is being made", async () => {
    await db.aiUsage.deleteMany({ where: { customerId: shopper } });
    const before = await left();
    const withdrawing: GenerateImage = async (input) => {
      await db.customer.update({ where: { id: shopper }, data: { aiConsentAt: null } });
      return fake(input);
    };
    expect((await ask({}, shopper, withdrawing)).kind).toBe("aiConsent");
    expect(await left()).toBe(before);
  });
});

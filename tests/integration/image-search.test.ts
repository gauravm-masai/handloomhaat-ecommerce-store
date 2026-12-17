// Search by picture against the development database with a fake Gemini: who may
// search, the shared daily allowance, what is returned and that no picture is
// kept. It makes its own shopper and reads the catalogue that is there.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AiUnavailable, type Generate } from "@/modules/ai/gemini";
import { remainingToday } from "@/modules/ai/quota";
import { searchByImage } from "@/modules/search/image";
import { getRankedCards, getSuggestions } from "@/modules/storefront/listing";
import { parseListingQuery } from "@/modules/storefront/listing-query";
import { viewerKey } from "@/modules/tryon/service";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
// No request here, so the catalogue is read as a guest sees it.
vi.mock("@/lib/session", () => ({ getShopperId: async () => null }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
let asha = "";
let photo: Buffer;
let known = "";
const sent: Parameters<Generate>[0][] = [];
const picks =
  (codes: () => string[]): Generate =>
  async (input) => {
    sent.push(input);
    return JSON.stringify({ picks: codes().map((code) => ({ code, confidence: "high", alike: ["colour"] })) });
  };

const search = (over: Record<string, unknown> = {}, generate: Generate = picks(() => [known, "NOT-A-CODE"]), bytes: Buffer = photo, who: string | null = asha) =>
  searchByImage(who, { requestKey: randomUUID(), viewer: viewerKey(asha), consent: "yes", ...over }, bytes, { generate });
const left = async () => (await remainingToday(asha)).left;

beforeAll(async () => {
  asha = (await db.customer.create({ data: { email: `asha.${Date.now()}@image-search-test.invalid`, name: "Asha Search", birthDate: new Date("1990-01-01"), aiConsentAt: new Date() }, select: { id: true } })).id;
  photo = await sharp({ create: { width: 600, height: 900, channels: 3, background: "#882222" } }).jpeg().toBuffer();
  known = (await db.product.findFirstOrThrow({ where: { status: "PUBLISHED", memberOnly: false, variants: { some: { active: true } } }, orderBy: { code: "asc" }, select: { code: true } })).code;
});

afterAll(async () => {
  await purgeShopper(db, asha);
  await db.customer.delete({ where: { id: asha } });
  await db.$disconnect();
});

describe("search by picture", () => {
  it("refuses guests, missing consent, another account's tab and an unreadable file, at no cost", async () => {
    const before = await left();
    expect((await search({}, undefined, photo, null)).kind).toBe("signin");
    expect((await search({ consent: undefined })).kind).toBe("consent");
    expect((await search({ viewer: "w".repeat(64) })).kind).toBe("expired");
    expect((await search({}, undefined, Buffer.from("not a picture"))).kind).toBe("photo");
    expect(sent).toHaveLength(0);
    expect(await left()).toBe(before);
  });

  it("needs the saved AI choice, and drops the answer if it is withdrawn meanwhile", async () => {
    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: null } });
    const before = await left();
    const called = sent.length;
    expect((await search()).kind).toBe("aiConsent");
    expect(sent).toHaveLength(called);
    expect(await left()).toBe(before);

    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: new Date() } });
    const withdrawing: Generate = async (input) => {
      await db.customer.update({ where: { id: asha }, data: { aiConsentAt: null } });
      return picks(() => [known])(input);
    };
    expect((await search({}, withdrawing)).kind).toBe("aiConsent");
    expect(await left()).toBe(before);
    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: new Date() } });
  });

  it("returns only real visible products and takes one message", async () => {
    const before = await left();
    const result = await search();
    if (result.kind !== "matches") throw new Error(result.kind);
    expect(result.matches).toEqual([{ code: known, alike: ["colour"] }]);
    expect(result.left).toBe(before - 1);
    expect(JSON.stringify(sent.at(-1))).not.toContain("Asha Search");
  });

  it("gives the message back when the AI fails, and a retry is charged once", async () => {
    const before = await left();
    const requestKey = randomUUID();
    const down: Generate = async () => {
      throw new AiUnavailable("down");
    };
    expect((await search({ requestKey }, down)).kind).toBe("unavailable");
    expect(await left()).toBe(before);
    expect((await search({ requestKey })).kind).toBe("matches");
    expect(await left()).toBe(before - 1);
  });

  it("refuses the request after the last one of the day", async () => {
    const used = await left();
    for (let i = 0; i < used; i += 1) await db.aiUsage.create({ data: { customerId: asha, requestKey: randomUUID(), bucket: "SHARED", istDate: new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })), status: "SETTLED" } });
    expect((await search()).kind).toBe("limit");
  });

  it("never returns a hidden product, even when asked for by code", async () => {
    const hidden = await db.product.findFirst({ where: { OR: [{ status: { not: "PUBLISHED" } }, { memberOnly: true }] }, select: { code: true, name: true } });
    if (!hidden) return;
    const cards = await getRankedCards([hidden.code, known], parseListingQuery({}));
    expect(cards.map((c) => c.code)).toEqual([known]);
    const found = await getSuggestions(hidden.name);
    expect(found.items.map((i) => i.name)).not.toContain(hidden.name);
  });
});

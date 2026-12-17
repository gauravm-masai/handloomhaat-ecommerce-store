// The stylist against the development database with a fake Gemini: who may ask,
// the shared daily allowance, the budget, and that nothing said is stored. It
// makes its own shoppers and reads the catalogue that is there.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AiUnavailable, type Generate } from "@/modules/ai/gemini";
import { remainingToday } from "@/modules/ai/quota";
import { askStylist } from "@/modules/stylist/service";
import { purgeShopper } from "../support/db";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const stamp = Date.now();
let asha = "";
let photo: Buffer;
const sent: Parameters<Generate>[0][] = [];
const answers =
  (over: Record<string, unknown> = {}): Generate =>
  async (input) => {
    sent.push(input);
    return JSON.stringify({ onTopic: true, preferences: { type: "saree", budget: 20_000, occasion: "Wedding" }, picks: ["NOT-A-CODE"], reply: "Silk holds its pleats.", ...over });
  };

const ask = (over: Record<string, unknown> = {}, generate: Generate = answers(), bytes: Buffer | null = null, who: string | null = asha) =>
  askStylist(who, { mode: "ask", text: "A wedding saree for asha@example.com", prefs: {}, history: [], anchor: null, shown: [], requestKey: randomUUID(), viewer: "v".repeat(64), ...over }, bytes, { generate });
const left = async () => (await remainingToday(asha)).left;

beforeAll(async () => {
  asha = (await db.customer.create({ data: { email: `asha.${stamp}@stylist-test.invalid`, name: "Asha Stylist", birthDate: new Date("1990-01-01"), aiConsentAt: new Date() }, select: { id: true } })).id;
  photo = await sharp({ create: { width: 600, height: 900, channels: 3, background: "#882222" } }).jpeg().toBuffer();
});

afterAll(async () => {
  await purgeShopper(db, asha);
  await db.customer.delete({ where: { id: asha } });
  await db.$disconnect();
});

describe("the stylist", () => {
  it("refuses guests and another account's tab without calling the AI", async () => {
    expect((await ask({}, answers(), null, null)).kind).toBe("signin");
    const stale = await askStylist(asha, { mode: "ask", text: "hi", prefs: {}, history: [], anchor: null, shown: [], requestKey: randomUUID(), viewer: "v".repeat(64) }, null, { generate: answers(), viewer: () => "w".repeat(64) });
    expect(stale.kind).toBe("expired");
    expect(sent).toHaveLength(0);
  });

  it("needs the saved AI choice, and drops an answer if it is withdrawn meanwhile", async () => {
    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: null } });
    const called = sent.length;
    expect((await ask()).kind).toBe("aiConsent");
    expect(sent).toHaveLength(called);
    expect(await left()).toBe(20 - (await db.aiUsage.count({ where: { customerId: asha, status: { in: ["RESERVED", "SETTLED"] } } })));

    // Consent given, then withdrawn while the AI is still answering.
    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: new Date() } });
    const before = await left();
    const withdrawing: Generate = async (input) => {
      await db.customer.update({ where: { id: asha }, data: { aiConsentAt: null } });
      return answers()(input);
    };
    expect((await ask({}, withdrawing)).kind).toBe("aiConsent");
    expect(await left()).toBe(before);

    // The chip filters never call the AI, so they need no consent.
    expect((await ask({ mode: "filter", text: "" })).kind).toBe("answer");
    await db.customer.update({ where: { id: asha }, data: { aiConsentAt: new Date() } });
  });

  it("shows only real products within the budget, takes one message and stores no words", async () => {
    const before = await left();
    const result = await ask();
    if (result.kind !== "answer") throw new Error(result.kind);
    expect(result.cards.length).toBeGreaterThan(0);
    for (const card of result.cards) expect(card.pricePaise).toBeLessThanOrEqual(2_000_000);
    // A pick the catalogue does not hold means the model's words are not used.
    expect(result.reply).not.toContain("pleats");
    expect(await left()).toBe(before - 1);
    // No name or email address goes to the AI.
    const payload = JSON.stringify(sent.at(-1));
    expect(payload).not.toContain("asha@example.com");
    expect(payload).not.toContain("Asha Stylist");
    expect(await db.chatConversation.count({ where: { customerId: asha } })).toBe(0);
  });

  it("does not repeat the model's words about a piece that misses what was asked for", async () => {
    const result = await ask({}, answers({ preferences: { type: "saree", fabric: "Wool", weave: "Kanjeevaram" }, picks: [], reply: "This wool drape is lovely." }));
    if (result.kind !== "answer") throw new Error(result.kind);
    expect(result.reply).not.toContain("lovely");
    expect(result.cards[0].mismatches.length).toBeGreaterThan(0);
  });

  it("costs nothing when the question is off topic, the AI fails or preferences are only edited", async () => {
    const before = await left();
    const off = await ask({}, answers({ onTopic: false }));
    expect(off).toMatchObject({ kind: "answer", cards: [] });
    const down: Generate = async () => {
      throw new AiUnavailable("down");
    };
    expect((await ask({}, down)).kind).toBe("unavailable");
    expect((await ask({}, async () => "not json")).kind).toBe("unavailable");
    const calls = sent.length;
    expect((await ask({ mode: "filter", text: "", prefs: { type: "saree" } })).kind).toBe("answer");
    expect(sent).toHaveLength(calls);
    expect(await left()).toBe(before);
  });

  it("needs consent for a photo, and sends a clean copy with it", async () => {
    expect((await ask({ photoKind: "inspiration" }, answers(), photo)).kind).toBe("consent");
    expect((await ask({ photoKind: "inspiration", consent: "yes" }, answers(), Buffer.from("no picture"))).kind).toBe("photo");
    expect((await ask({ photoKind: "wardrobe", consent: "yes" }, answers(), photo)).kind).toBe("answer");
    expect(sent.at(-1)?.turns[0].images).toHaveLength(1);
  });

  it("stops at the shared daily limit", async () => {
    const results = [];
    for (let n = await left(); n >= 0; n--) results.push((await ask()).kind);
    expect(results.at(-1)).toBe("limit");
    expect(results.filter((k) => k === "answer").length).toBe(results.length - 1);
  });
});

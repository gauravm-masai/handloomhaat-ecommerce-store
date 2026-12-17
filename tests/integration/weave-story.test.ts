// The weave story against the development database with a fake Gemini: it is saved once
// for a weave and state, read by anyone, and a bad or failed answer saves nothing.
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { AiUnavailable, type Generate } from "@/modules/ai/gemini";
import { sourceKey } from "@/modules/weave-story/rules";
import { getWeaveStory, makeWeaveStory } from "@/modules/weave-story/service";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const db = getDb();
const weave = `Testweave ${Date.now()}`;
const state = "Teststate";
const story =
  "This test weave comes from a quiet corner of the country, where cotton yarn is set on a simple frame loom and woven slowly by hand. The cloth is light, soft and breathable, with a gentle texture that suits warm days and long celebrations, and it softens further with every wash.";
const sent: Parameters<Generate>[0][] = [];
const says = (text: string): Generate => async (input) => {
  sent.push(input);
  return text;
};

afterAll(async () => {
  await db.weaveStory.deleteMany({ where: { sourceKey: sourceKey(weave, state) } });
  await db.$disconnect();
});
beforeAll(async () => {
  await db.weaveStory.deleteMany({ where: { sourceKey: sourceKey(weave, state) } });
});

describe("weave stories", () => {
  it("saves nothing when the AI fails or gives an answer that fails the checks", async () => {
    const down: Generate = async () => {
      throw new AiUnavailable("down");
    };
    expect(await makeWeaveStory(weave, state, { generate: down })).toBe("failed");
    expect(await makeWeaveStory(weave, state, { generate: says("Too short.") })).toBe("failed");
    expect(await makeWeaveStory(weave, state, { generate: says(`${story} It is certified authentic.`) })).toBe("failed");
    expect(await getWeaveStory(weave, state)).toBeNull();
  });

  it("saves one story, which anyone can read, and never writes it again", async () => {
    expect(await makeWeaveStory(weave, state, { generate: says(story) })).toBe("saved");
    expect(await getWeaveStory(weave, state)).toBe(story);
    const calls = sent.length;
    expect(await makeWeaveStory(weave, state, { generate: says(story) })).toBe("exists");
    expect(sent).toHaveLength(calls);
    expect(await db.weaveStory.count({ where: { sourceKey: sourceKey(weave, state) } })).toBe(1);
  });

  it("sends only the weave, the state and craft notes: no shopper details", async () => {
    expect(sent[0].turns[0].text).toContain(`Weave: ${weave}`);
    expect(sent[0].turns[0].text).toContain("State of origin: Teststate");
  });

  it("shows nothing when the weave or state is missing", async () => {
    expect(await getWeaveStory(null, "Goa")).toBeNull();
    expect(await getWeaveStory("Ilkal", null)).toBeNull();
  });
});

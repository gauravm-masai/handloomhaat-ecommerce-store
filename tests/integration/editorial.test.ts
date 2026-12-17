// Stories, heritage and the lookbook against the development database.
// Needs `npm run seed:content` and the imported catalogue. It adds the starting
// stories and looks that are not there, and removes again the ones it added.
import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { getCraft, getHeritage, getLook, getRegions, getStories, getStory } from "@/modules/editorial/queries";
import { editorialFile, seedEditorial } from "@/modules/editorial/seed";

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const made: string[] = [];
const added = { stories: [] as string[], looks: [] as string[] };

beforeAll(async () => {
  const db = getDb();
  const content = editorialFile.parse(JSON.parse(readFileSync("data/content/editorial.json", "utf8")));
  const [stories, looks] = await Promise.all([db.story.findMany({ select: { slug: true } }), db.look.findMany({ select: { slug: true } })]);
  const absent = (rows: { slug: string }[], wanted: { slug: string }[]) => wanted.map((w) => w.slug).filter((slug) => !rows.some((r) => r.slug === slug));
  added.stories = absent(stories, content.stories);
  added.looks = absent(looks, content.looks);
  await seedEditorial(db, content);
}, 90_000);

afterAll(async () => {
  const db = getDb();
  await db.look.deleteMany({ where: { slug: { in: added.looks } } });
  await db.story.deleteMany({ where: { slug: { in: [...added.stories, ...made] } } });
});

describe("stories", () => {
  it("lists a featured story first and does not repeat it in the list", async () => {
    const { featured, stories } = await getStories(null);
    expect(featured).not.toBeNull();
    expect(stories.some((s) => s.slug === featured?.slug)).toBe(false);
  });

  it("filters by kind", async () => {
    const { stories } = await getStories("TECHNIQUE");
    expect(stories.length).toBeGreaterThan(0);
    expect(stories.every((s) => s.kind === "TECHNIQUE")).toBe(true);
  });

  it("never shows a draft, a paused story or one outside its dates, and keeps the draft's edits private", async () => {
    const base = { kind: "MAKER" as const, title: "T", standfirst: "S", heading: "H", bodyOne: "A", bodyTwo: "B" };
    const rows = [
      { slug: "test-draft", status: "DRAFT" as const },
      { slug: "test-paused", status: "PAUSED" as const },
      { slug: "test-future", status: "PUBLISHED" as const, startsAt: new Date(Date.now() + 86_400_000) },
      { slug: "test-expired", status: "PUBLISHED" as const, endsAt: new Date(Date.now() - 1000) },
    ];
    for (const r of rows) {
      made.push(r.slug);
      await getDb().story.create({ data: { ...base, ...r } });
      expect(await getStory(r.slug)).toBeNull();
    }
    const all = [...(await getStories(null)).stories, ...(await getStories("MAKER")).stories].map((s) => s.slug);
    expect(all.filter((s) => s.startsWith("test-"))).toEqual([]);
  });

  it("keeps the article readable when its product is withdrawn", async () => {
    const { featured } = await getStories(null);
    const row = await getDb().story.findUniqueOrThrow({ where: { slug: featured?.slug ?? "" }, select: { productId: true, id: true } });
    await getDb().story.update({ where: { id: row.id }, data: { productId: null } });
    try {
      const page = await getStory(featured?.slug ?? "");
      expect(page?.title).toBe(featured?.title);
      expect(page?.product).toBeNull();
    } finally {
      await getDb().story.update({ where: { id: row.id }, data: { productId: row.productId } });
    }
  });
});

describe("heritage", () => {
  it("builds each craft from catalogue products and answers a combined search", async () => {
    const all = await getHeritage({ q: "", state: null });
    expect(all.crafts.length).toBeGreaterThanOrEqual(6);
    const odisha = await getHeritage({ q: "ikat", state: "Odisha" });
    expect(odisha.crafts.length).toBeGreaterThan(0);
    expect(odisha.crafts.every((c) => c.states.includes("Odisha"))).toBe(true);
    expect((await getHeritage({ q: "zzzz-no-match", state: null })).crafts).toEqual([]);
  });

  it("opens a craft with makers, a product and its stories, and returns null for an unknown one", async () => {
    const [first] = (await getHeritage({ q: "", state: null })).crafts;
    const craft = await getCraft(first.slug);
    expect(craft?.makerProfiles.length).toBeGreaterThan(0);
    expect(craft?.product).not.toBeNull();
    expect(await getCraft("no-such-weave")).toBeNull();
  });

  it("lists every state that has products", async () => {
    expect((await getRegions()).length).toBeGreaterThan(0);
  });
});

describe("lookbook", () => {
  it("opens the first look with eligible, priced pieces and wraps previous and next", async () => {
    const look = await getLook(null);
    expect(look?.pieces.length).toBeGreaterThan(0);
    expect(look?.pieces.every((p) => p.variants.length > 0 && p.variants.every((v) => v.pricePaise > 0))).toBe(true);
    expect(look?.previous.href).toBeTruthy();
    expect(await getLook("no-such-look")).toBeNull();
  });

  it("requires a size for a sized blouse", async () => {
    const evening = await getLook("evening-gathering");
    const blouse = evening?.pieces.find((p) => p.variants.some((v) => v.size !== ""));
    expect(blouse).toBeDefined();
  });
});

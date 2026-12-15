// The public weaver profile read, against the development database. Read only.
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { getWeaver } from "@/modules/storefront/weaver";

vi.mock("server-only", () => ({}));
// React's per-request cache is only available while rendering; outside it, call straight through.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

describe("weaver profile", () => {
  it("returns the maker with only public, published products", async () => {
    const first = await getDb().weaver.findFirstOrThrow({ orderBy: { code: "asc" }, select: { slug: true, name: true, id: true } });
    const weaver = await getWeaver(first.slug);
    expect(weaver?.name).toBe(first.name);
    expect(weaver?.products.length).toBeGreaterThan(0);

    const hidden = await getDb().product.findMany({
      where: { weaverId: first.id, OR: [{ status: { not: "PUBLISHED" } }, { memberOnly: true }] },
      select: { slug: true },
    });
    const shown = new Set(weaver?.products.map((p) => p.slug));
    expect(hidden.filter((h) => shown.has(h.slug))).toEqual([]);
  });

  it("exposes no private fields", async () => {
    const first = await getDb().weaver.findFirstOrThrow({ select: { slug: true } });
    const keys = Object.keys((await getWeaver(first.slug)) ?? {});
    expect(keys.filter((k) => /login|earning|job|email|phone/i.test(k))).toEqual([]);
  });

  it("returns null for an unknown address", async () => {
    expect(await getWeaver("no-such-weaver")).toBeNull();
  });
});

describe("weaver profile extras", () => {
  it("keeps the artist's pictures apart from catalogue views, and never lists the weaver among other makers", async () => {
    const first = await getDb().weaver.findFirstOrThrow({ orderBy: { code: "asc" }, select: { slug: true } });
    const weaver = await getWeaver(first.slug);
    expect(weaver?.portfolio.every((s) => s.kind === "portfolio")).toBe(true);
    expect(weaver?.catalogueViews.every((s) => s.kind === "catalogue")).toBe(true);
    expect(weaver?.others.length).toBeLessThanOrEqual(4);
    expect(weaver?.others.some((m) => m.id === weaver.id)).toBe(false);
  });

  it("puts makers from the same state first", async () => {
    const all = await getDb().weaver.findMany({ select: { slug: true, state: true } });
    const state = all.find((w) => all.filter((x) => x.state === w.state).length > 1);
    if (!state) return; // every maker is in a different state: nothing to prefer
    const weaver = await getWeaver(state.slug);
    expect(weaver?.others[0].state).toBe(state.state);
  });

  it("shows craft notes only from a published, public product of this weaver", async () => {
    const first = await getDb().weaver.findFirstOrThrow({ orderBy: { code: "asc" }, select: { slug: true } });
    const weaver = await getWeaver(first.slug);
    if (weaver?.craft) expect(weaver.products.map((p) => p.name)).toContain(weaver.craft.productName);
  });
});

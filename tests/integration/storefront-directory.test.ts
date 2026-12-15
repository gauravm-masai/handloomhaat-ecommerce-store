// The weaver directory read, against the development database. Read only.
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { getDirectory } from "@/modules/storefront/directory";
import { parseDirectoryQuery } from "@/modules/storefront/directory-query";

vi.mock("server-only", () => ({}));
// React's per-request cache is only available while rendering; outside it, call straight through.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const q = (raw: Record<string, string>) => parseDirectoryQuery(raw);

describe("weaver directory", () => {
  it("lists every weaver once, with totals over the whole directory", async () => {
    const all = await getDirectory(q({}));
    const weavers = await getDb().weaver.count();
    expect(all.makers).toHaveLength(weavers);
    expect(all.totals.makers).toBe(weavers);
    expect(new Set(all.makers.map((m) => m.id)).size).toBe(weavers);
    expect(all.totals.pieces).toBe(all.makers.reduce((n, m) => n + m.count, 0));
    expect(all.states).toContain(all.makers[0].state);
  });

  it("counts only public, published products, each once", async () => {
    const all = await getDirectory(q({}));
    const rows = await getDb().product.groupBy({
      by: ["weaverId"],
      where: { status: "PUBLISHED", memberOnly: false, weaverId: { not: null } },
      _count: true,
    });
    const expected = new Map(rows.map((r) => [r.weaverId, r._count]));
    for (const m of all.makers) expect(m.count).toBeLessThanOrEqual(expected.get(m.id) ?? 0);
  });

  it("filters by state and keeps the whole directory totals", async () => {
    const all = await getDirectory(q({}));
    const state = all.makers[0].state;
    const some = await getDirectory(q({ state }));
    expect(some.makers.length).toBeGreaterThan(0);
    expect(some.makers.every((m) => m.state === state)).toBe(true);
    expect(some.totals).toEqual(all.totals);
  });

  it("shows all of a maker's pieces when a weave filter finds them", async () => {
    const all = await getDirectory(q({}));
    const withWeave = all.makers.find((m) => m.weaves.length > 0)!;
    const found = await getDirectory(q({ weave: withWeave.weaves[0] }));
    expect(found.makers.find((m) => m.id === withWeave.id)?.count).toBe(withWeave.count);
  });

  it("returns nothing for nonsense and exposes no private fields", async () => {
    expect((await getDirectory(q({ q: "zzzzqq" }))).makers).toEqual([]);
    const keys = Object.keys((await getDirectory(q({}))).makers[0]);
    expect(keys.filter((k) => /login|earning|job|email|phone|story/i.test(k))).toEqual([]);
  });
});

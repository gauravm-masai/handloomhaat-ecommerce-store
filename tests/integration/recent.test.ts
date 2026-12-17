// Recently viewed against the development database. Read only.
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { hydrateRecent } from "@/modules/recent/actions";

vi.mock("server-only", () => ({}));
// No request here, so the visitor is a guest.
vi.mock("@/lib/session", () => ({ getShopperId: async () => null, getVisitKey: async () => "guest" }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const listed = { status: "PUBLISHED", memberOnly: false, variants: { some: { active: true } } } as const;

describe("recently viewed details", () => {
  it("come back in the order viewed, priced from today's variants", async () => {
    const products = await getDb().product.findMany({ where: listed, select: { id: true }, orderBy: { code: "desc" }, take: 3 });
    const ids = products.map((p) => p.id);
    const { owner, cards } = await hydrateRecent(ids);
    expect(owner).toBe("guest");
    expect(cards.map((c) => c.id)).toEqual(ids);
    expect(cards.every((c) => c.price && c.category)).toBe(true);
  });

  it("say nothing about a hidden or unknown product", async () => {
    const db = getDb();
    const open = await db.product.findFirstOrThrow({ where: listed, select: { id: true } });
    const hidden = await db.product.findMany({ where: { OR: [{ status: { not: "PUBLISHED" } }, { memberOnly: true }] }, select: { id: true }, take: 20 });
    const { cards } = await hydrateRecent([...hidden.map((p) => p.id), "00000000-0000-4000-8000-000000000000", open.id]);
    expect(cards.map((c) => c.id)).toEqual([open.id]);
  });

  it("refuse anything that is not a product ID", async () => {
    await expect(hydrateRecent(["/products/anything"])).rejects.toThrow();
  });
});

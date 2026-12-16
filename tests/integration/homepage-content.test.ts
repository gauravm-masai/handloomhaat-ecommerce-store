// Homepage content tables, against the development database. Every test rolls back.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { publicProducts } from "@/modules/catalog/visibility";
import { seedContent, seedFiles, type SeedInput } from "@/modules/content/seed";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");

const ROLLBACK = new Error("rollback");
async function inRollback(work: (tx: Prisma.TransactionClient) => Promise<void>) {
  try {
    await getDb().$transaction(async (tx) => {
      await work(tx);
      throw ROLLBACK;
    }, { maxWait: 15_000, timeout: 120_000 });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
}
const load = <K extends keyof typeof seedFiles>(name: K) =>
  seedFiles[name].parse(JSON.parse(readFileSync(`data/content/${name}.json`, "utf8"))) as SeedInput[K];
const input = (): SeedInput => ({ strings: load("strings"), settings: load("settings"), nav: load("nav"), terms: load("terms"), map: load("map"), home: load("home") });

describe("seed content", () => {
  it("adds nothing on a second run and keeps a manager's edit", async () => {
    await inRollback(async (tx) => {
      const db = tx as unknown as PrismaClient;
      await seedContent(db, input());
      await tx.uiString.update({ where: { key: "home.shop.heading" }, data: { text: "Edited by Marketing" } });
      await tx.taxonomyTerm.updateMany({ where: { kind: "WEAVE", name: "Kanjeevaram" }, data: { description: "Edited" } });

      const again = await seedContent(db, input());
      expect(Object.values(again.added).every((n) => n === 0)).toBe(true);
      expect((await tx.uiString.findUniqueOrThrow({ where: { key: "home.shop.heading" } })).text).toBe("Edited by Marketing");
      expect((await tx.taxonomyTerm.findFirstOrThrow({ where: { kind: "WEAVE", name: "Kanjeevaram" } })).description).toBe("Edited");
    });
  }, 120_000);

  it("has a term for every weave, fabric, state and occasion the catalogue uses", async () => {
    const db = getDb();
    // The seed's rule: a members-only piece must not put its weave or state in the public menus.
    const products = await db.product.findMany({ where: publicProducts, select: { weave: true, fabric: true, state: true, occasion: true } });
    const terms = await db.taxonomyTerm.findMany({ select: { kind: true, name: true } });
    const have = new Set(terms.map((t) => `${t.kind}:${t.name}`));
    const missing = products.flatMap((p) =>
      ([["WEAVE", p.weave], ["FABRIC", p.fabric], ["STATE", p.state], ["OCCASION", p.occasion]] as const)
        .filter(([k, v]) => v && !have.has(`${k}:${v}`))
        .map(([k, v]) => `${k}:${v}`),
    );
    expect(missing).toEqual([]);
  });

  it("has every string key the homepage asks for", async () => {
    const keys = new Set((await getDb().uiString.findMany({ select: { key: true } })).map((r) => r.key));
    const wanted = load("strings").map((s) => s.key);
    expect(wanted.filter((k) => !keys.has(k))).toEqual([]);
  });
});

describe("hero slides", () => {
  it("are loaded as 20 stories across the three kinds plus one fallback", async () => {
    const rows = await getDb().heroSlide.findMany({ select: { story: true, fallback: true, paused: true } });
    expect(rows.filter((r) => !r.fallback)).toHaveLength(20);
    expect(rows.filter((r) => r.fallback)).toHaveLength(1);
    for (const story of ["INSPIRE", "DISCOVER", "CONNECT"] as const) {
      expect(rows.some((r) => r.story === story && !r.fallback)).toBe(true);
    }
  });

  it("cannot link to a product without one", async () => {
    await expect(
      inRollback(async (tx) => {
        const media = await tx.mediaAsset.findFirstOrThrow();
        await tx.heroSlide.create({
          data: { code: "bad", story: "INSPIRE", mediaId: media.id, headline: "h", body: "b", primaryLabel: "p", primaryKind: "PRODUCT" },
        });
      }),
    ).rejects.toThrow();
  });

  it("allows only one fallback", async () => {
    await expect(
      inRollback(async (tx) => {
        const media = await tx.mediaAsset.findFirstOrThrow();
        await tx.heroSlide.create({
          data: { code: "second-fallback", story: "INSPIRE", mediaId: media.id, fallback: true, headline: "h", body: "b", primaryLabel: "p", primaryKind: "PATH", primaryRef: "/" },
        });
      }),
    ).rejects.toThrow();
  });
});

describe("newsletter table", () => {
  it("stores an address once and only in lower case", async () => {
    await expect(
      inRollback(async (tx) => {
        await tx.newsletterSubscriber.create({ data: { email: "a@example.com" } });
        await tx.newsletterSubscriber.create({ data: { email: "a@example.com" } });
      }),
    ).rejects.toThrow();
    await expect(
      inRollback(async (tx) => {
        await tx.newsletterSubscriber.create({ data: { email: "A@Example.com" } });
      }),
    ).rejects.toThrow();
  });
});

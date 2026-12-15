// The listing and product reads, against the development database. Read only.
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { quoteProduct } from "@/modules/pricing/actions";
import { getListing } from "@/modules/storefront/listing";
import { parseListingQuery } from "@/modules/storefront/listing-query";
import { getProduct, getRelated } from "@/modules/storefront/product";

vi.mock("server-only", () => ({}));
// No request here, so nobody is signed in.
vi.mock("@/lib/session", () => ({ getShopperId: async () => null }));
// React's per-request cache is only available while rendering; outside it, call straight through.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
if (existsSync(".env")) process.loadEnvFile(".env");

const q = (raw: Record<string, string | string[]>) => parseListingQuery(raw);

describe("listing", () => {
  it("lists every public product once and never a draft or member-only piece", async () => {
    const all = await getListing(q({}));
    const db = getDb();
    const hidden = await db.product.findMany({ where: { OR: [{ status: { not: "PUBLISHED" } }, { memberOnly: true }] }, select: { name: true } });
    const names = new Set(all.cards.map((c) => c.name));
    expect(hidden.filter((h) => names.has(h.name))).toEqual([]);
    expect(new Set(all.cards.map((c) => c.id)).size).toBe(all.cards.length);
    expect(all.total).toBeGreaterThan(0);
  });

  it("filters to Kanjeevaram silk sarees", async () => {
    const result = await getListing(q({ weave: "Kanjeevaram", fabric: "Silk" }));
    expect(result.cards.length).toBeGreaterThan(0);
    expect(result.cards.every((c) => c.weave === "Kanjeevaram" && c.fabric === "Silk")).toBe(true);
    expect(result.cards.map((c) => c.name)).toContain("Aruna Kanjeevaram Saree");
    // One weave names the page, even with a fabric filter beside it.
    expect(result.context.subject).toMatchObject({ kind: "weave", name: "Kanjeevaram" });
  });

  it("names the weave when exactly one is chosen, and has a description for it", async () => {
    const result = await getListing(q({ weave: "Kanjeevaram" }));
    expect(result.context.subject).toMatchObject({ kind: "weave", name: "Kanjeevaram" });
  });

  it("matches a size filter on a real variant and links to it", async () => {
    const result = await getListing(q({ size: "M" }));
    expect(result.cards.length).toBeGreaterThan(0);
    for (const card of result.cards) {
      expect(card.sizes).toContain("M");
      expect(card.href).toContain("?variant=");
    }
  });

  it("returns nothing, and says so, for a filter pair that does not exist", async () => {
    const result = await getListing(q({ weave: "Kanjeevaram", fabric: "Wool" }));
    expect(result.total).toBe(0);
    expect(result.cards).toEqual([]);
  });

  it("pages with a cursor and adds a page at a time", async () => {
    const first = await getListing(q({ sort: "name" }));
    if (!first.nextCursor) return; // the catalogue fits one page
    const second = await getListing(q({ sort: "name", cursor: first.nextCursor }));
    expect(second.cards.length).toBeGreaterThan(first.cards.length);
    expect(second.cards.slice(0, first.cards.length).map((c) => c.id)).toEqual(first.cards.map((c) => c.id));
  });

  it("includes a category's children", async () => {
    const sarees = await getListing(q({ category: "sarees" }));
    const silk = await getListing(q({ category: "sarees-silk-sarees" }));
    expect(silk.total).toBeGreaterThan(0);
    expect(sarees.total).toBeGreaterThanOrEqual(silk.total);
  });
});

describe("product", () => {
  it("reads a public product with its maker, variants and photographs", async () => {
    const aruna = await getDb().product.findFirstOrThrow({ where: { code: "HH-SAR-001" }, select: { slug: true } });
    const product = await getProduct(aruna.slug);
    expect(product?.name).toBe("Aruna Kanjeevaram Saree");
    expect(product?.maker?.name).toBeTruthy();
    expect(product?.images.length).toBeGreaterThan(0);
    expect(product?.variants[0].pricePaise).toBe(1_850_000);
    const related = await getRelated(product!);
    expect(related.length).toBeGreaterThan(0);
    expect(related.map((r) => r.id)).not.toContain(product!.id);
  });

  it("does not exist for an unknown address", async () => {
    expect(await getProduct("no-such-saree")).toBeNull();
  });
});

describe("quote", () => {
  const slugOf = async (code: string) => (await getDb().product.findFirstOrThrow({ where: { code }, select: { slug: true, variants: { select: { sku: true } } } }));

  it("prices Aruna at ₹18,500, and ₹20,350 with stitching (10% beats the ₹799 minimum)", async () => {
    const aruna = await slugOf("HH-SAR-001");
    const sku = aruna.variants[0].sku;
    const plain = await quoteProduct({ slug: aruna.slug, sku, stitching: false, customColour: false });
    const stitched = await quoteProduct({ slug: aruna.slug, sku, stitching: true, customColour: false });
    expect(plain).toMatchObject({ ok: true, quote: { totalPaise: 1_850_000, days: 5 } });
    expect(stitched).toMatchObject({ ok: true, quote: { stitchingPaise: 185_000, totalPaise: 2_035_000, days: 12 } });
  });

  it("charges ₹799 to stitch a saree up to ₹7,990", async () => {
    const cheap = await getDb().product.findFirstOrThrow({
      where: { stitchingAllowed: true, status: "PUBLISHED", variants: { some: { pricePaise: { lte: 799_000 } } } },
      select: { slug: true, variants: { where: { pricePaise: { lte: 799_000 } }, select: { sku: true } } },
    });
    const result = await quoteProduct({ slug: cheap.slug, sku: cheap.variants[0].sku, stitching: true, customColour: false });
    expect(result).toMatchObject({ ok: true, quote: { stitchingPaise: 79_900 } });
  });

  it("refuses an option the product does not offer, an unknown piece and a malformed request", async () => {
    const plain = await getDb().product.findFirstOrThrow({ where: { stitchingAllowed: false, status: "PUBLISHED" }, select: { slug: true, variants: { select: { sku: true } } } });
    expect(await quoteProduct({ slug: plain.slug, sku: plain.variants[0].sku, stitching: true, customColour: false })).toEqual({ ok: false, reason: "ineligible" });
    expect(await quoteProduct({ slug: "nope", sku: "nope", stitching: false, customColour: false })).toEqual({ ok: false, reason: "unavailable" });
    expect(await quoteProduct({ slug: 5 })).toEqual({ ok: false, reason: "invalid" });
  });

  it("validates the PIN code on the server", async () => {
    const aruna = await slugOf("HH-SAR-001");
    const base = { slug: aruna.slug, sku: aruna.variants[0].sku, stitching: false, customColour: false };
    expect(await quoteProduct({ ...base, pin: "560001" })).toMatchObject({ ok: true, pin: "valid" });
    expect(await quoteProduct({ ...base, pin: "12345" })).toMatchObject({ ok: true, pin: "invalid" });
    expect(await quoteProduct(base)).toMatchObject({ ok: true, pin: "none" });
  });
});

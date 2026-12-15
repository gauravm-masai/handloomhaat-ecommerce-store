// Owner import of the hero campaigns (data/heroes). Same shape as the catalogue
// import: check every row, report each rejection with its row number and reason,
// load what passed. A slide or picture that already exists is left alone, so a
// manager's edits survive a second run.

import { z } from "zod";
import type { CsvRow } from "@/modules/catalog/import/csv";

export const HERO_COLUMNS = [
  "filename", "product_code", "skus", "product", "colour", "weaver_code", "maker", "town", "state", "theme",
  "headline", "description", "primary_cta", "primary_type", "primary_target", "secondary_cta", "secondary_type",
  "secondary_target", "alt", "focal_x_pct", "focal_y_pct", "story_type", "status", "source", "review",
] as const;

const percent = z.coerce.number().int().min(0).max(100);

const rowSchema = z.object({
  filename: z.string().regex(/^[A-Za-z0-9._-]+\.(png|jpe?g|webp)$/i, "must be a plain file name ending .png, .jpg or .webp"),
  product_code: z.string().min(1),
  weaver_code: z.string().min(1),
  headline: z.string().min(1).max(120),
  description: z.string().min(1).max(300),
  primary_cta: z.string().min(1).max(40),
  primary_type: z.enum(["product", "weaver"]),
  secondary_cta: z.string().max(40),
  secondary_type: z.union([z.enum(["product", "weaver"]), z.literal("")]),
  alt: z.string().min(1).max(250),
  focal_x_pct: percent,
  focal_y_pct: percent,
  story_type: z.enum(["INSPIRE", "DISCOVER", "CONNECT"]),
  status: z.literal("PUBLISHED", "status must be PUBLISHED: there is no draft state"),
  source: z.string(),
  review: z.string(),
  theme: z.string(),
});

export type HeroInput = {
  code: string;
  file: string;
  story: "INSPIRE" | "DISCOVER" | "CONNECT";
  productCode: string;
  weaverCode: string;
  headline: string;
  body: string;
  primary: { label: string; kind: "PRODUCT" | "WEAVER" | "TERM"; ref: string | null };
  secondary: { label: string; kind: "PRODUCT" | "WEAVER" } | null;
  alt: string;
  focalX: number;
  focalY: number;
  credit: string | null;
  theme: string | null;
  reviewNote: string | null;
  row: number;
};

export type HeroRejection = { row: number; key: string; reason: string };

export type HeroLookups = {
  /** product code → its weaver code and weave, for products on sale */
  products: Map<string, { weaverCode: string | null; weave: string | null }>;
  weavers: Set<string>;
};

export type HeroTemplates = { discoverPrimaryLabel: string };

/** Checks rows against the catalogue. Pure, so it is tested without a database. */
export function planHeroes(
  rows: CsvRow[],
  lookups: HeroLookups,
  templates: HeroTemplates,
): { slides: HeroInput[]; rejections: HeroRejection[] } {
  const slides: HeroInput[] = [];
  const rejections: HeroRejection[] = [];
  const seen = new Set<string>();

  for (const { row, cells } of rows) {
    const key = cells.filename || `row ${row}`;
    const parsed = rowSchema.safeParse(cells);
    if (!parsed.success) {
      const reason = parsed.error.issues.map((i) => `${i.path.join(".") || "row"}: ${i.message}`).join("; ");
      rejections.push({ row, key, reason });
      continue;
    }
    const r = parsed.data;
    const code = r.filename.replace(/\.[^.]+$/, "");
    const problems: string[] = [];
    if (seen.has(code)) problems.push("filename: used by an earlier row");
    const product = lookups.products.get(r.product_code);
    if (!product) problems.push(`product_code: ${r.product_code} is not a product on sale`);
    if (!lookups.weavers.has(r.weaver_code)) problems.push(`weaver_code: ${r.weaver_code} is not a known maker`);
    if (product && product.weaverCode && product.weaverCode !== r.weaver_code) {
      problems.push(`weaver_code: ${r.weaver_code} does not make ${r.product_code}`);
    }
    if (r.secondary_cta && !r.secondary_type) problems.push("secondary_type: needed when secondary_cta is set");
    if (problems.length) {
      rejections.push({ row, key, reason: problems.join("; ") });
      continue;
    }
    seen.add(code);

    // Discover opens the weave, not the piece worn; the piece moves to the second action.
    const weave = product?.weave ?? null;
    const discover = r.story_type === "DISCOVER" && weave;
    slides.push({
      code,
      file: r.filename,
      story: r.story_type,
      productCode: r.product_code,
      weaverCode: r.weaver_code,
      headline: r.headline,
      body: r.description,
      primary: discover
        ? { label: templates.discoverPrimaryLabel.replace("{weave}", weave), kind: "TERM", ref: `WEAVE:${weave}` }
        : { label: r.primary_cta, kind: r.primary_type === "product" ? "PRODUCT" : "WEAVER", ref: null },
      secondary: discover
        ? { label: r.primary_cta, kind: "PRODUCT" }
        : r.secondary_cta
          ? { label: r.secondary_cta, kind: r.secondary_type === "product" ? "PRODUCT" : "WEAVER" }
          : null,
      alt: r.alt,
      focalX: r.focal_x_pct,
      focalY: r.focal_y_pct,
      credit: r.source || null,
      theme: r.theme || null,
      reviewNote: r.review || null,
      row,
    });
  }
  return { slides, rejections };
}

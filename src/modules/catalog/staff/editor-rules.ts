// The product editor's rules with no database, shared by the screen and the server.
import { z } from "zod";
import { slugify } from "../import/slug";
import { personalisationSchema } from "./personalisation-rules";
import { variantSchema } from "./variant-rules";

/** Kept within the hosting limit for one request. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MIN_UPLOAD_WIDTH = 640;
export const MIN_UPLOAD_HEIGHT = 800;

export const TEXT_FIELDS = ["productType", "weave", "fabric", "state", "region", "craft", "occasion"] as const;
/** The craft passport's own fields, in the order shown. */
export const PASSPORT_FIELDS = ["technique", "materials", "dimensions", "specifications", "process", "care"] as const;

export const FIELD_LABELS: Record<string, string> = {
  name: "Product name",
  categoryId: "Category",
  productType: "Product type",
  description: "Description",
  weave: "Weave",
  fabric: "Fabric",
  state: "State of origin",
  region: "Region",
  craft: "Craft",
  occasion: "Occasion",
  technique: "Technique",
  materials: "Materials",
  dimensions: "Dimensions",
  specifications: "Specifications",
  process: "Production process",
  care: "Care instructions",
  weaver: "Linked weaver",
  cover: "Cover photo",
};

const short = z.string().trim().max(120);
const long = z.string().trim().max(4000);

export const productSchema = z.object({
  name: z.string().transform((v) => v.trim().replace(/\s+/g, " ")).pipe(z.string().min(1).max(120)),
  categoryId: z.uuid().nullable(),
  productType: short,
  description: long,
  weave: short,
  fabric: short,
  state: short,
  region: short,
  craft: short,
  occasion: short,
  technique: long,
  materials: long,
  dimensions: long,
  specifications: long,
  process: long,
  care: long,
  collectionIds: z.array(z.uuid()).max(100),
  /** The photos to keep, in gallery order. One left out is removed. */
  images: z.array(z.object({ id: z.uuid(), altText: z.string().trim().min(1).max(200), variantKey: z.string().max(40).nullable().optional() })).max(40),
  /** The whole SKU list. Left out, SKUs are not touched. */
  variants: z.array(variantSchema).max(100).optional(),
  /** Left out, personalisation is not touched. */
  personalisation: personalisationSchema.optional(),
  coverId: z.uuid().nullable(),
  tryOnAllowed: z.boolean(),
  tryOnImageId: z.uuid().nullable(),
});
export type ProductInput = z.input<typeof productSchema>;

/** What a published product must keep (PRD-03 J02). Price and SKU are checked with the variants. */
export function missingForLive(p: { name: string; categoryId: string | null; weave: string | null; state: string | null; fabric: string | null; weaverId: string | null; photos: number }): string[] {
  const has = { name: p.name, categoryId: p.categoryId, weave: p.weave, fabric: p.fabric, state: p.state, weaver: p.weaverId, cover: p.photos > 0 };
  return Object.entries(has).flatMap(([key, value]) => (value ? [] : [FIELD_LABELS[key]]));
}

export type Blocker = { label: string; tab: "details" | "images" | "variants" };

/** Everything that stops publication, all at once, with the tab that fixes each. */
export function publishBlockers(p: Parameters<typeof missingForLive>[0] & { hasPricedSku: boolean }): Blocker[] {
  const blockers = missingForLive(p).map((label): Blocker => ({ label, tab: label === FIELD_LABELS.cover ? "images" : "details" }));
  return p.hasPricedSku ? blockers : [...blockers, { label: "A priced SKU", tab: "variants" }];
}

/** Optional craft passport details that are still empty. They never block publishing. */
export const missingPassport = (p: Partial<Record<(typeof PASSPORT_FIELDS)[number], string | null>>) => PASSPORT_FIELDS.filter((f) => !p[f]).map((f) => FIELD_LABELS[f]);

/** A new product's code. Random, so it never depends on how many products there are. */
export const draftCode = (random: string) => `HH-NEW-${random.toUpperCase()}`;

/** The page address from the name, with the code added when the name is taken (as the import does). */
export function productSlug(name: string, code: string, taken: ReadonlySet<string>): string {
  const base = slugify(name) || slugify(code);
  return taken.has(base) || base === "new" ? `${base}-${slugify(code)}` : base;
}

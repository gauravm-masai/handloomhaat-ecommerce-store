// The staff product directory's filters. Pure, so it is tested without a database.
import { z } from "zod";

export const PRODUCT_PAGE_SIZE = 6;

export const STATUS_LABELS = { DRAFT: "Draft", PUBLISHED: "Published", UNPUBLISHED: "Withdrawn" } as const;

const text = z.string().trim().max(100).catch("");
const id = z.union([z.uuid(), z.literal("")]).catch("");

/** Anything malformed in the address is ignored, never an error. */
export const productQuerySchema = z.object({
  q: text,
  category: id,
  status: z.enum(["", "DRAFT", "PUBLISHED", "UNPUBLISHED"]).catch(""),
  weave: text,
  fabric: text,
  state: text,
  collection: id,
  sort: z.enum(["asc", "desc"]).catch("asc"),
  page: z.coerce.number().int().min(1).catch(1),
});
export type ProductQuery = z.infer<typeof productQuerySchema>;

/** The address's search part for these filters, leaving out anything at its default. */
export function productSearch(query: ProductQuery): string {
  const params = new URLSearchParams(
    Object.entries(query).flatMap(([k, v]) => (v && !(k === "page" && v === 1) && !(k === "sort" && v === "asc") ? [[k, String(v)]] : [])),
  );
  return params.size ? `?${params}` : "";
}

export type CategoryNode = { id: string; name: string; parentId: string | null; position: number };

/** A category and everything under it. A loop in the data cannot make this run forever. */
export function withDescendants(all: CategoryNode[], rootId: string): string[] {
  const found = new Set([rootId]);
  // A Set also visits entries added while it is being walked.
  for (const parent of found) for (const c of all) if (c.parentId === parent) found.add(c.id);
  return [...found];
}

/** Categories in tree order, each labelled with its path: "Sarees › Silk Sarees". */
export function categoryOptions(all: CategoryNode[]): { id: string; label: string }[] {
  const out: { id: string; label: string }[] = [];
  const walk = (parentId: string | null, path: string) => {
    all
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
      .forEach((c) => {
        const label = path ? `${path} › ${c.name}` : c.name;
        out.push({ id: c.id, label });
        walk(c.id, label);
      });
  };
  walk(null, "");
  return out;
}

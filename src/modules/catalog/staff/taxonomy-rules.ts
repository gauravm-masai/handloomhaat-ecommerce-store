// Category and collection rules with no database, shared by the screens and the server.
import { z } from "zod";
import { MAX_CATEGORY_DEPTH } from "../import/plan";
import { slugify } from "../import/slug";
import { withDescendants, type CategoryNode } from "./query";

export { MAX_CATEGORY_DEPTH };

const name = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(60).refine((v) => slugify(v) !== "" && !v.includes(">")));
const ids = z.array(z.uuid()).max(1000).transform((list) => [...new Set(list)]);

export const categorySchema = z.object({ name, parentId: z.uuid().nullable(), productIds: ids });
export const collectionSchema = z.object({ name, productIds: ids });

export const nameKey = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** How many levels a category sits from the top: 1 for a top-level one. */
export function depthOf(all: CategoryNode[], id: string | null): number {
  let depth = 0;
  for (let at = id; at && depth <= all.length; depth += 1) at = all.find((c) => c.id === at)?.parentId ?? null;
  return depth;
}

/** How many levels a category and its subcategories take up. */
const heightOf = (all: CategoryNode[], id: string): number => 1 + Math.max(0, ...all.filter((c) => c.parentId === id).map((c) => heightOf(all, c.id)));

/** Why a category cannot go under this parent, or null. A new category has no id yet. */
export function parentProblem(all: CategoryNode[], id: string | null, parentId: string | null): "cycle" | "depth" | "missing" | null {
  if (!parentId) return null;
  if (!all.some((c) => c.id === parentId)) return "missing";
  if (id && withDescendants(all, id).includes(parentId)) return "cycle";
  return depthOf(all, parentId) + (id ? heightOf(all, id) : 1) > MAX_CATEGORY_DEPTH ? "depth" : null;
}

/** The page address: the path as the catalogue import writes it, numbered if taken. */
export function freeSlug(wanted: string, taken: ReadonlySet<string>): string {
  if (!taken.has(wanted)) return wanted;
  let n = 2;
  while (taken.has(`${wanted}-${n}`)) n += 1;
  return `${wanted}-${n}`;
}

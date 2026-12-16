// A term is the store's entry for a weave, fabric, state and so on: its menu link,
// place and description. Publishing makes any that are missing, so a new value
// reaches the menus without anyone running a script. No server-only guard: the
// catalogue import script uses this too.
import type { Prisma } from "@/generated/prisma/client";
import { slugify } from "./import/slug";

const FIELDS = [["WEAVE", "weave"], ["FABRIC", "fabric"], ["STATE", "state"], ["REGION", "region"], ["OCCASION", "occasion"]] as const;
/** Where the seed puts a value with no written entry: after those Marketing has ordered. */
const UNORDERED = 1000;

/**
 * Adds the missing terms of one published product, inside the caller's
 * transaction. An existing term is never changed. The description is left empty.
 */
export async function ensureTerms(tx: Prisma.TransactionClient, productId: string): Promise<void> {
  const product = await tx.product.findUnique({
    where: { id: productId },
    select: { status: true, weave: true, fabric: true, state: true, region: true, occasion: true, variants: { select: { colour: true } } },
  });
  if (product?.status !== "PUBLISHED") return;
  const named = [
    ...FIELDS.map(([kind, field]) => ({ kind, name: product[field] })),
    ...[...new Set(product.variants.map((v) => v.colour))].map((name) => ({ kind: "COLOUR" as const, name })),
  ];
  const data = named.flatMap(({ kind, name }) => (name ? [{ kind, name, slug: slugify(name), position: UNORDERED }] : []));
  if (data.length > 0) await tx.taxonomyTerm.createMany({ data, skipDuplicates: true });
}

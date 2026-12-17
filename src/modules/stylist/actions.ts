"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getShopperId } from "@/lib/session";
import { addPlainLines } from "@/modules/cart/service";
import { productsFor } from "@/modules/catalog/visibility";
import { isMember } from "@/modules/loyalty/membership";

const input = z.array(z.string().min(1).max(200)).min(1).max(3);

/**
 * Adds a whole look at once: every piece or none. Only pieces with nothing to
 * choose qualify; the server finds each variant and its price itself.
 */
export async function addLookToBag(raw: unknown): Promise<{ ok: true } | { ok: false; reason: "signin" | "invalid" | "unavailable" | "limit" | "not_found" }> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const slugs = [...new Set(parsed.data)];
  const products = await getDb().product.findMany({
    where: { ...productsFor(await isMember(customerId)), slug: { in: slugs } },
    select: { variants: { where: { active: true }, select: { id: true, pricePaise: true } } },
  });
  if (products.length !== slugs.length || products.some((p) => p.variants.length !== 1)) return { ok: false, reason: "unavailable" };
  const outcome = await addPlainLines(customerId, products.map((p) => ({ variantId: p.variants[0].id, pricePaise: Number(p.variants[0].pricePaise) })));
  if (outcome.ok) revalidatePath("/", "layout");
  // Adding never names a bag version, so it cannot be "stale"; the type just has to say so.
  if (outcome.ok) return { ok: true };
  return { ok: false, reason: outcome.reason === "stale" ? "unavailable" : outcome.reason };
}

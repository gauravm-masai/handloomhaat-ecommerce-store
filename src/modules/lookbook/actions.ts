"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getShopperId } from "@/lib/session";
import { addPlainLines, getBagCount } from "@/modules/cart/service";
import { getLook, toChoices } from "@/modules/editorial/queries";
import { resolvePicks, subtotalPaise } from "@/modules/editorial/rules";

// The browser says which look and which pieces and sizes were chosen, and the
// total it showed. Who the shopper is, which pieces belong to the look and what
// each costs are all decided here.
const input = z.object({
  slug: z.string().min(1).max(200),
  picks: z.array(z.object({ code: z.string().min(1).max(80), sku: z.string().max(120).nullable() })).max(12),
  expectedPaise: z.number().int().min(0),
});

export type LookResult =
  | { ok: true; count: number; totalPaise: number }
  | { ok: false; reason: "signin" | "invalid" | "empty" | "unavailable" | "limit" }
  | { ok: false; reason: "size"; code: string }
  | { ok: false; reason: "price"; totalPaise: number };

export async function addLookToBag(raw: unknown): Promise<LookResult> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };

  const look = await getLook(parsed.data.slug);
  if (!look || look.slug !== parsed.data.slug || look.pieces.length === 0) return { ok: false, reason: "unavailable" };

  const resolved = resolvePicks(toChoices(look.pieces), parsed.data.picks);
  if (!resolved.ok) return resolved.reason === "size" ? { ok: false, reason: "size", code: resolved.code } : { ok: false, reason: resolved.reason };

  // A price that moved since the page was drawn is shown first; nothing is added until it is accepted.
  const totalPaise = subtotalPaise(resolved.lines);
  if (totalPaise !== parsed.data.expectedPaise) return { ok: false, reason: "price", totalPaise };

  const variants = await getDb().variant.findMany({ where: { sku: { in: resolved.lines.map((l) => l.sku) }, active: true }, select: { id: true, sku: true } });
  const idBySku = new Map(variants.map((v) => [v.sku, v.id]));
  const items = resolved.lines.map((l) => ({ variantId: idBySku.get(l.sku), pricePaise: l.pricePaise }));
  if (items.some((i) => !i.variantId)) return { ok: false, reason: "unavailable" };

  const outcome = await addPlainLines(customerId, items as { variantId: string; pricePaise: number }[]);
  if (!outcome.ok) return { ok: false, reason: "limit" };
  revalidatePath("/", "layout");
  return { ok: true, count: await getBagCount(customerId), totalPaise };
}

"use server";

import { z } from "zod";
import { getDb } from "@/lib/db";
import { productsFor } from "@/modules/catalog/visibility";
import { getShopperId } from "@/lib/session";
import { isMember } from "@/modules/loyalty/membership";
import { getPolicy } from "./policy";
import { isIndianPin, promisedDate, quote, type Quote } from "./quote";

const input = z.object({
  slug: z.string().min(1).max(200),
  sku: z.string().min(1).max(200),
  stitching: z.boolean(),
  customColour: z.boolean(),
  pin: z.string().max(12).optional(),
});

export type QuoteResult =
  | { ok: true; quote: Quote; delivery: { iso: string; label: string }; pin: "valid" | "invalid" | "none" }
  | { ok: false; reason: "invalid" | "unavailable" | "ineligible" };

/**
 * The price and delivery date for a product as configured. The browser sends
 * only which options it wants; the price, the fees and the days are worked out
 * here from the database, so nothing the browser says can change them.
 */
export async function quoteProduct(raw: unknown): Promise<QuoteResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { slug, sku, stitching, customColour, pin } = parsed.data;

  // A member-only piece can be priced only for a member; for anyone else it does not exist.
  const customerId = await getShopperId();
  const product = await getDb().product.findFirst({
    where: { ...productsFor(customerId ? await isMember(customerId) : false), slug },
    select: {
      stitchingAllowed: true,
      customColourAllowed: true,
      variants: { where: { sku, active: true }, select: { pricePaise: true } },
    },
  });
  if (!product || product.variants.length === 0) return { ok: false, reason: "unavailable" };
  // A forged request for an option the product does not offer is refused.
  if ((stitching && !product.stitchingAllowed) || (customColour && !product.customColourAllowed)) {
    return { ok: false, reason: "ineligible" };
  }

  const result = quote(Number(product.variants[0].pricePaise), { stitching, customColour }, await getPolicy());
  return {
    ok: true,
    quote: result,
    delivery: promisedDate(new Date(), result.days),
    pin: pin === undefined || pin.trim() === "" ? "none" : isIndianPin(pin) ? "valid" : "invalid",
  };
}

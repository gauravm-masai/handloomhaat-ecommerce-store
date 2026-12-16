"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getShopperId } from "@/lib/session";
import { recordStep, VISITOR_COOKIE, VISITOR_PATTERN } from "@/modules/funnel/record";
import type { BenefitView } from "./contracts";
import { confirmCheckout, previewBenefits, reviewCheckout, type Confirmation, type ReviewResult } from "./service";

// The browser sends the form and the payment choice. It never sends who the
// shopper is, a price or a total: those are worked out here.

export async function startCheckout(raw: unknown): Promise<ReviewResult | { ok: false; reason: "signin" }> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  return reviewCheckout(customerId, raw);
}

/** Prices the bag with a code, points and gift coupon the shopper chose, so the page can show what each is worth. Nothing is spent. */
export async function previewOffers(raw: unknown): Promise<{ ok: true; view: BenefitView } | { ok: false; reason: "signin" | "error" }> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const result = await previewBenefits(customerId, raw);
  return result.ok ? result : { ok: false, reason: "error" };
}

export async function payForOrder(raw: unknown): Promise<Confirmation | { kind: "signin" }> {
  const customerId = await getShopperId();
  if (!customerId) return { kind: "signin" };
  const result = await confirmCheckout(customerId, raw);
  // The bag is now empty and the header count changes, so every page is refreshed after the commit.
  if (result.kind === "confirmed") {
    // The last step of the visit funnel is written here, so a browser cannot claim an order it did not place.
    const visitorId = (await cookies()).get(VISITOR_COOKIE)?.value;
    if (visitorId && VISITOR_PATTERN.test(visitorId)) await recordStep(visitorId, "CONFIRMATION", `confirm:${result.orderId}`);
    revalidatePath("/", "layout");
  }
  return result;
}

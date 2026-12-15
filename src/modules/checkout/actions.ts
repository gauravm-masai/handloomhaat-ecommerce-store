"use server";

import { revalidatePath } from "next/cache";
import { getShopperId } from "@/lib/session";
import { confirmCheckout, reviewCheckout, type Confirmation, type ReviewResult } from "./service";

// The browser sends the form and the payment choice. It never sends who the
// shopper is, a price or a total: those are worked out here.

export async function startCheckout(raw: unknown): Promise<ReviewResult | { ok: false; reason: "signin" }> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  return reviewCheckout(customerId, raw);
}

export async function payForOrder(raw: unknown): Promise<Confirmation | { kind: "signin" }> {
  const customerId = await getShopperId();
  if (!customerId) return { kind: "signin" };
  const result = await confirmCheckout(customerId, raw);
  // The bag is now empty and the header count changes, so every page is refreshed after the commit.
  if (result.kind === "confirmed") revalidatePath("/", "layout");
  return result;
}

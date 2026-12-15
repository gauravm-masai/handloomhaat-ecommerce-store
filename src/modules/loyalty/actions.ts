"use server";

import { revalidatePath } from "next/cache";
import { getShopperId } from "@/lib/session";
import { joinMembership } from "./service";

/** Enrols the signed-in shopper at Silver. Safe to repeat. Who the shopper is comes from the session, never from the form. */
export async function joinNow(): Promise<{ ok: true; created: boolean } | { ok: false; reason: "signin" }> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const { created } = await joinMembership(customerId);
  revalidatePath("/membership");
  revalidatePath("/account");
  revalidatePath("/offers");
  return { ok: true, created };
}

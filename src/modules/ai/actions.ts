"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getShopperId } from "@/lib/session";

/** Save or withdraw the AI choice. It is the same choice as My Account, Preferences. Withdrawing is always allowed. */
export async function setAiConsent(raw: unknown): Promise<boolean> {
  const customerId = await getShopperId();
  const agreed = z.boolean().safeParse(raw);
  if (!agreed.success || !customerId) return false;
  const current = await getDb().customer.findUnique({ where: { id: customerId }, select: { aiConsentAt: true } });
  // The time is kept when nothing changes, so saving twice never moves it.
  if (Boolean(current?.aiConsentAt) !== agreed.data) await getDb().customer.update({ where: { id: customerId }, data: { aiConsentAt: agreed.data ? new Date() : null } });
  revalidatePath("/account/preferences");
  return true;
}

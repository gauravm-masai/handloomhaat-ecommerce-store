"use server";

import { z } from "zod";
import { getShopperId } from "@/lib/session";
import { eligibility, getTryOnItem, setConsent, type TryOnItem } from "./service";

export async function setTryOnConsent(raw: unknown): Promise<boolean> {
  const customerId = await getShopperId();
  const agreed = z.boolean().safeParse(raw);
  if (!agreed.success || !customerId) return false;
  // Consent can always be withdrawn; giving it needs an adult.
  if (agreed.data && (await eligibility(customerId)) !== "ok") return false;
  await setConsent(customerId, agreed.data);
  return true;
}

export async function loadTryOnItem(raw: unknown): Promise<TryOnItem | null> {
  const customerId = await getShopperId();
  const slug = z.string().min(1).max(200).safeParse(raw);
  if (!slug.success || !customerId || (await eligibility(customerId)) !== "ok") return null;
  return getTryOnItem(customerId, slug.data);
}

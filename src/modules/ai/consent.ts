import "server-only";
import { getDb } from "@/lib/db";

/**
 * Has this shopper agreed to AI features? It is the saved choice they make in My Account,
 * Preferences, or on the stylist, image search and support chat boxes. Every call to the AI
 * on a shopper's behalf checks it on the server, as try-on checks its own consent.
 */
export async function hasAiConsent(customerId: string): Promise<boolean> {
  const row = await getDb().customer.findUnique({ where: { id: customerId }, select: { aiConsentAt: true } });
  return Boolean(row?.aiConsentAt);
}

import "server-only";
import { getDb } from "@/lib/db";

/** Whether the shopper has joined. Member-only pieces and member offers depend on this alone, never on a value from the browser. */
export async function isMember(customerId: string): Promise<boolean> {
  return (await getDb().membership.count({ where: { customerId } })) > 0;
}

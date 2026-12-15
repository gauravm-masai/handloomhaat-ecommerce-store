import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";

// Result of a sign-up. The page turns each kind into its own message from ui_string.
export type SubscribeResult = { kind: "subscribed" } | { kind: "duplicate" } | { kind: "invalid" } | { kind: "failed" };

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Records an address once. Nothing else is linked to it and nothing is sent in this build. */
export async function subscribe(input: unknown): Promise<SubscribeResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { kind: "invalid" };
  try {
    await getDb().newsletterSubscriber.create({ data: { email: parsed.data } });
    return { kind: "subscribed" };
  } catch (error) {
    // A unique-key violation means the address is already on the list.
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { kind: "duplicate" };
    }
    return { kind: "failed" };
  }
}

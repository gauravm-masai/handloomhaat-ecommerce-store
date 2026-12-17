"use server";

import { revalidatePath } from "next/cache";
import { getShopperId } from "@/lib/session";
import { cancelLines, type CancelOutcome } from "./cancel";

// The browser says which order and lines. Who the shopper is, whether the lines
// may still be cancelled and what is refunded are all decided on the server.
export async function cancelItems(raw: unknown): Promise<CancelOutcome | { kind: "signin" }> {
  const customerId = await getShopperId();
  if (!customerId) return { kind: "signin" };
  const result = await cancelLines(customerId, raw);
  if (result.kind === "cancelled") revalidatePath("/account/orders", "layout");
  return result;
}

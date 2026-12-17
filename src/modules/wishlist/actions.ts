"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getShopperId } from "@/lib/session";
import { MAX_QUANTITY, lineConfigSchema } from "@/modules/cart/config";
import { moveToBag, moveToWishlist, removeEntry, removeProduct, restoreEntries, saveProduct, type MoveOutcome, type RemovedEntry } from "./service";

// The browser names a product, an entry or a line. Who the shopper is, whether it
// is theirs and what it costs are all decided on the server.
const productInput = z.object({ productId: z.uuid() });
const entryInput = z.object({ id: z.uuid() });
const moveInput = entryInput.extend({ sku: z.string().max(200).nullable(), expectedPaise: z.number().int().min(0) });
const lineInput = z.object({ lineId: z.uuid(), expectedVersion: z.number().int().min(0).optional() });
const restoreInput = z
  .array(
    z.object({
      productId: z.uuid(),
      variantId: z.uuid().nullable(),
      configKey: z.string().max(600),
      config: lineConfigSchema.nullable(),
      quantity: z.number().int().min(1).max(MAX_QUANTITY),
      savedPricePaise: z.number().int().min(0).nullable(),
      savedAt: z.iso.datetime(),
    }),
  )
  .min(1)
  .max(50);

type Refusal = { ok: false; reason: "signin" | "invalid" | "unavailable" | "not_found" | "limit" | "stale" };

/** The hearts, the counts, the list and the bag all change together. */
const refresh = () => revalidatePath("/", "layout");

/** Signed in and well formed, or a refusal. */
async function read<T>(schema: z.ZodType<T>, raw: unknown): Promise<{ customerId: string; data: T } | Refusal> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const parsed = schema.safeParse(raw);
  return parsed.success ? { customerId, data: parsed.data } : { ok: false, reason: "invalid" };
}

export async function saveToWishlist(raw: unknown): Promise<{ ok: true } | Refusal> {
  const input = await read(productInput, raw);
  if ("ok" in input) return input;
  if (!(await saveProduct(input.customerId, input.data.productId))) return { ok: false, reason: "unavailable" };
  refresh();
  return { ok: true };
}

export async function unsaveProduct(raw: unknown): Promise<{ ok: true; removed: RemovedEntry[] } | Refusal> {
  const input = await read(productInput, raw);
  if ("ok" in input) return input;
  const removed = await removeProduct(input.customerId, input.data.productId);
  refresh();
  return { ok: true, removed };
}

export async function removeFromWishlist(raw: unknown): Promise<{ ok: true; removed: RemovedEntry[] } | Refusal> {
  const input = await read(entryInput, raw);
  if ("ok" in input) return input;
  const removed = await removeEntry(input.customerId, input.data.id);
  refresh();
  return removed ? { ok: true, removed: [removed] } : { ok: false, reason: "not_found" };
}

export async function restoreToWishlist(raw: unknown): Promise<{ ok: true } | Refusal> {
  const input = await read(restoreInput, raw);
  if ("ok" in input) return input;
  const restored = await restoreEntries(input.customerId, input.data);
  refresh();
  return restored ? { ok: true } : { ok: false, reason: "unavailable" };
}

export async function moveSavedToBag(raw: unknown): Promise<MoveOutcome | Refusal> {
  const input = await read(moveInput, raw);
  if ("ok" in input) return input;
  const outcome = await moveToBag(input.customerId, input.data);
  refresh();
  return outcome;
}

export async function moveBagLineToWishlist(raw: unknown): Promise<{ ok: true } | Refusal> {
  const input = await read(lineInput, raw);
  if ("ok" in input) return input;
  const outcome = await moveToWishlist(input.customerId, input.data.lineId, input.data.expectedVersion);
  refresh();
  return outcome;
}

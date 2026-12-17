"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getShopperId } from "@/lib/session";
import { MAX_QUANTITY, stitchChoiceSchema } from "./config";
import { addLine, getBagCount, removeLine, setQuantity, type CartFailure } from "./service";
import { saveStudioLine, studioInput, type StudioFailure } from "./studio";

// The browser says which product and which choices it wants. Who the shopper is,
// what it costs and whether the line is theirs are all decided on the server.
const addInput = z.object({
  slug: z.string().min(1).max(200),
  sku: z.string().min(1).max(200),
  stitching: stitchChoiceSchema.nullable(),
  customColour: z.string().max(80).nullable(),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
  wishlistItemId: z.uuid().optional(),
});
const lineInput = z.object({ lineId: z.uuid() });
const quantityInput = lineInput.extend({ quantity: z.number().int().min(1).max(MAX_QUANTITY) });

export type CartActionResult = { ok: true; count: number } | { ok: false; reason: CartFailure | "signin" };

/** A change is shown everywhere at once: the bag page and the count in the header. */
function refreshBag() {
  revalidatePath("/", "layout");
}

async function finish(customerId: string, outcome: { ok: true } | { ok: false; reason: CartFailure }): Promise<CartActionResult> {
  if (!outcome.ok) return outcome;
  refreshBag();
  return { ok: true, count: await getBagCount(customerId) };
}

export async function addToBag(raw: unknown): Promise<CartActionResult> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const parsed = addInput.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  return finish(customerId, await addLine(customerId, parsed.data));
}

export async function changeQuantity(raw: unknown): Promise<CartActionResult> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const parsed = quantityInput.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  return finish(customerId, await setQuantity(customerId, parsed.data.lineId, parsed.data.quantity));
}

export async function removeFromBag(raw: unknown): Promise<CartActionResult> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const parsed = lineInput.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  return finish(customerId, await removeLine(customerId, parsed.data.lineId));
}

export type StudioActionResult =
  | { ok: true; count: number; lineId: string }
  | { ok: false; reason: StudioFailure | "signin"; errors?: Record<string, string> };

/** The studio's confirm step: add a new configured line, or replace the choices of one the shopper owns. */
export async function saveStudio(raw: unknown): Promise<StudioActionResult> {
  const customerId = await getShopperId();
  if (!customerId) return { ok: false, reason: "signin" };
  const parsed = studioInput.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const outcome = await saveStudioLine(customerId, parsed.data);
  if (!outcome.ok) return outcome;
  refreshBag();
  return { ok: true, lineId: outcome.lineId, count: await getBagCount(customerId) };
}

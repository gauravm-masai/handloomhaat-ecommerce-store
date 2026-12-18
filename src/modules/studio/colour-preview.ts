import "server-only";
import sharp from "sharp";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { type GenerateImage, type ImageData } from "@/modules/ai/gemini";
import { aiAvailable, generateImageFor } from "@/modules/ai/gateway";
import { hasAiConsent } from "@/modules/ai/consent";
import { release, remainingToday, reserve, settle } from "@/modules/ai/quota";
import { isShade } from "@/modules/cart/shade";
import { isMember } from "@/modules/loyalty/membership";
import { getProduct } from "@/modules/storefront/product";
import { colourPrompt } from "./colour-rules";

export const colourPreviewInput = z.object({
  slug: z.string().min(1).max(200),
  sku: z.string().min(1).max(200),
  /** A shade of the maker's palette, or a "#rrggbb" colour. */
  shade: z.string().trim().min(1).max(80),
  /** One per click. A retry reuses it, so it takes one message, not two. */
  requestKey: z.uuid(),
});

export type ColourPreviewResult =
  | { kind: "preview"; image: string; left: number; limit: number }
  /** The piece already comes in this colour, so its own photographs are the preview. Nothing is used from the allowance. */
  | { kind: "exists"; colour: string }
  | { kind: "limit"; limit: number }
  | { kind: "signin" | "aiConsent" | "invalid" | "duplicate" | "unavailable" };

type Deps = { generate?: GenerateImage; photo?: (url: string) => Promise<ImageData>; now?: Date };

async function fetchPhoto(url: string): Promise<ImageData> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`catalogue photo answered ${response.status}`);
  return { mimeType: response.headers.get("content-type") ?? "image/jpeg", data: Buffer.from(await response.arrayBuffer()).toString("base64") };
}

/** The shopper is an active customer who has agreed to AI features. */
async function allowed(customerId: string | null): Promise<"signin" | "aiConsent" | null> {
  if (!customerId) return "signin";
  const row = await getDb().customer.findUnique({ where: { id: customerId }, select: { status: true } });
  if (row?.status !== "ACTIVE") return "signin";
  return (await hasAiConsent(customerId)) ? null : "aiConsent";
}

/**
 * One AI colour preview of a catalogue photograph. The server picks the photograph
 * itself (the shopper sends no picture), takes one message from the shared daily
 * allowance of 20, asks Gemini with store: false, and hands the picture straight
 * back. Nothing is written to the database, storage or a log. Permissions are
 * checked before and again after the AI answers.
 */
export async function createColourPreview(customerId: string | null, raw: unknown, deps: Deps = {}): Promise<ColourPreviewResult> {
  const { generate = generateImageFor("colour_preview"), photo = fetchPhoto, now = new Date() } = deps;
  const refused = await allowed(customerId);
  if (refused) return { kind: refused };
  const id = customerId!;
  const parsed = colourPreviewInput.safeParse(raw);
  if (!parsed.success) return { kind: "invalid" };
  const { slug, sku, shade, requestKey } = parsed.data;

  const product = await getProduct(slug, await isMember(id));
  const variant = product?.variants.find((v) => v.sku === sku);
  if (!product || !variant || product.customColours === null) return { kind: "invalid" };
  if (!isShade(shade) && !product.customColours.includes(shade)) return { kind: "invalid" };
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (same(shade, variant.colour)) return { kind: "invalid" };
  const own = product.variants.find((v) => same(v.colour, shade));
  if (own) return { kind: "exists", colour: own.colour };

  const picture = product.images.find((i) => i.variantId === variant.id) ?? product.images.find((i) => i.variantId === null) ?? product.images[0];
  const url = picture?.fullUrl ?? picture?.url;
  if (!url) return { kind: "unavailable" };

  if (!(await aiAvailable("colour_preview"))) return { kind: "unavailable" };
  const key = `colour:${requestKey}`;
  // A picture is never stored, so a used key cannot be answered again; it must not be a way round the allowance.
  const used = await getDb().aiUsage.findUnique({ where: { customerId_requestKey: { customerId: id, requestKey: key } }, select: { status: true } });
  if (used && used.status !== "RELEASED") return { kind: "duplicate" };
  const slot = await reserve(id, key, now);
  if (!slot.ok) return { kind: "limit", limit: slot.limit };
  try {
    const result = await generate({ prompt: colourPrompt({ colour: variant.colour, shade }), images: [await photo(url)] });
    const late = await allowed(id);
    if (late) {
      await release(id, key);
      return { kind: late };
    }
    // Re-encoded in memory so the reply stays small whatever the model returns.
    const small = await sharp(Buffer.from(result.data, "base64")).resize(1200, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    await settle(id, key);
    return { kind: "preview", image: `data:image/jpeg;base64,${small.toString("base64")}`, ...(await remainingToday(id, now)) };
  } catch {
    // The reason is not logged: it could carry parts of the request.
    await release(id, key);
    return { kind: "unavailable" };
  }
}

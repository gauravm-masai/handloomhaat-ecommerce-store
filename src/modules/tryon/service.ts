import "server-only";
import { createHmac } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { type GenerateImage, type ImageData } from "@/modules/ai/gemini";
import { aiAvailable, generateImageFor } from "@/modules/ai/gateway";
import { istDate, release, reserveTryOn, settle, tryOnRemaining } from "@/modules/ai/quota";
import { isShade } from "@/modules/cart/shade";
import { productsFor } from "@/modules/catalog/visibility";
import { mediaUrl } from "@/modules/content/media";
import { isMember } from "@/modules/loyalty/membership";
import { tryOnKey } from "@/modules/media/image-delivery";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { getProduct, type DetailVariant, type StitchingOptions } from "@/modules/storefront/product";
import { drapePrompt, isAdult, MAX_UPLOAD_BYTES, MIN_PHOTO } from "./rules";

export type Eligibility = "ok" | "guest" | "underage";

/** Whether this shopper may try on at all: an active account, 18 or older by date of birth. */
export async function eligibility(customerId: string | null, now: Date = new Date()): Promise<Eligibility> {
  if (!customerId) return "guest";
  const c = await getDb().customer.findUnique({ where: { id: customerId }, select: { birthDate: true, status: true } });
  if (c?.status !== "ACTIVE") return "guest";
  return isAdult(c.birthDate, istDate(now)) ? "ok" : "underage";
}

/** Ties a browser tab to the account it was opened by, so a photo chosen under one account is never sent under another. */
export function viewerKey(customerId: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET must be set");
  return createHmac("sha256", secret).update(`try-on:${customerId}`).digest("hex");
}

export async function setConsent(customerId: string, agreed: boolean, now: Date = new Date()): Promise<void> {
  await getDb().customer.update({ where: { id: customerId }, data: { tryOnConsentAt: agreed ? now : null } });
}

export type TryOnItem = {
  slug: string;
  name: string;
  state: string | null;
  weave: string | null;
  picture: Picture | null;
  variants: DetailVariant[];
  stitching: StitchingOptions | null;
  customColours: string[] | null;
  /** A picture of each custom colour, by name, where staff have added one. */
  swatches: Record<string, string>;
};

type Eligible = { item: TryOnItem; productType: string | null; garmentKeys: Map<string, string> };

/**
 * A product that may be tried on: visible to this shopper, switched on for
 * try-on by staff and holding a try-on photo. Anything else is simply not found.
 */
async function findEligible(customerId: string, slug: string): Promise<Eligible | null> {
  const member = await isMember(customerId);
  const row = await getDb().product.findFirst({
    where: { ...productsFor(member), slug, tryOnAllowed: true },
    select: { productType: true, images: { orderBy: { position: "asc" }, select: { baseKey: true, kinds: true, altText: true, isTryOn: true, variantId: true } } },
  });
  const designated = row?.images.find((i) => i.isTryOn);
  const designatedKey = designated ? tryOnKey(designated) : null;
  if (!row || !designated || !designatedKey) return null;
  const product = await getProduct(slug, member);
  if (!product) return null;

  // The designated photo may show another colour. A variant with photos of its own is drawn from those.
  const colourOfId = new Map(product.variants.map((v) => [v.id, v.colour]));
  const garmentKeys = new Map(
    product.variants.map((v) => {
      const sameColour = !designated.variantId || colourOfId.get(designated.variantId) === v.colour;
      const own = sameColour ? null : row.images.find((i) => i.variantId && colourOfId.get(i.variantId) === v.colour);
      const picture = own ? toPicture(own, "fullscreen") : null;
      return [v.sku, picture?.url ?? mediaUrl(designatedKey)] as const;
    }),
  );
  const terms = product.customColours?.length
    ? await getDb().taxonomyTerm.findMany({ where: { kind: "COLOUR", name: { in: product.customColours } }, select: { name: true, media: { select: { objectKey: true } } } })
    : [];
  const swatches = Object.fromEntries(terms.flatMap((t) => (t.media ? [[t.name, mediaUrl(t.media.objectKey)] as const] : [])));
  return {
    productType: row.productType,
    garmentKeys,
    item: {
      slug: product.slug,
      name: product.name,
      state: product.state,
      weave: product.weave,
      picture: toPicture(designated, "gallery"),
      variants: product.variants,
      stitching: product.stitching,
      customColours: product.customColours,
      swatches,
    },
  };
}

export async function getTryOnItem(customerId: string, slug: string): Promise<TryOnItem | null> {
  return (await findEligible(customerId, slug))?.item ?? null;
}

export type TryOnChoice = { slug: string; name: string; picture: Picture | null };

export type TryOnPiece = { slug: string; name: string; meta: string; picture: Picture | null };

/** Every piece switched on for try-on that this visitor may see, for the page that lists them. */
export async function listAllTryOn(customerId: string | null): Promise<TryOnPiece[]> {
  const rows = await getDb().product.findMany({
    where: { ...productsFor(customerId ? await isMember(customerId) : false), tryOnAllowed: true, images: { some: { isTryOn: true } }, variants: { some: { active: true } } },
    orderBy: { code: "asc" },
    select: { slug: true, name: true, weave: true, state: true, images: { where: { isTryOn: true }, take: 1, select: { baseKey: true, kinds: true, altText: true } } },
  });
  return rows.map((r) => ({ slug: r.slug, name: r.name, meta: [r.weave, r.state].filter(Boolean).join(" · "), picture: toPicture(r.images[0], "gallery") }));
}

/** A few other pieces the same photo can be used with, same weave first. */
export async function listChoices(customerId: string, current: TryOnItem, count = 5): Promise<TryOnChoice[]> {
  const rows = await getDb().product.findMany({
    where: { ...productsFor(await isMember(customerId)), tryOnAllowed: true, images: { some: { isTryOn: true } }, variants: { some: { active: true } } },
    orderBy: { code: "asc" },
    select: { slug: true, name: true, weave: true, images: { where: { isTryOn: true }, take: 1, select: { baseKey: true, kinds: true, altText: true } } },
  });
  const others = rows.filter((r) => r.slug !== current.slug).sort((a, b) => Number(b.weave === current.weave) - Number(a.weave === current.weave));
  return [{ slug: current.slug, name: current.name, weave: current.weave, images: [] as typeof rows[number]["images"] }, ...others.slice(0, count - 1)].map((r) => ({
    slug: r.slug,
    name: r.name,
    picture: r.slug === current.slug ? current.picture : toPicture(r.images[0], "cart"),
  }));
}

/**
 * Checks what was uploaded by decoding it, then writes a fresh JPEG in memory,
 * which drops the camera, place and time details. Null when it is not acceptable.
 */
export async function preparePhoto(bytes: Buffer): Promise<ImageData | null> {
  if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) return null;
  try {
    const image = sharp(bytes, { limitInputPixels: 40_000_000 });
    const { format, width = 0, height = 0, orientation = 1 } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) return null;
    const [w, h] = orientation >= 5 ? [height, width] : [width, height];
    if (w < MIN_PHOTO.width || h < MIN_PHOTO.height) return null;
    const out = await image.rotate().resize(1536, 1536, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
    return { mimeType: "image/jpeg", data: out.toString("base64") };
  } catch {
    return null;
  }
}

async function fetchGarment(url: string): Promise<ImageData> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`garment picture answered ${response.status}`);
  return { mimeType: response.headers.get("content-type") ?? "image/jpeg", data: Buffer.from(await response.arrayBuffer()).toString("base64") };
}

export const previewInput = z.object({
  slug: z.string().min(1).max(200),
  sku: z.string().min(1).max(200),
  /** Empty for the variant's own colour. */
  customColour: z.string().max(80),
  requestKey: z.uuid(),
  viewer: z.string().length(64),
  consent: z.literal("yes"),
});

export type PreviewResult =
  | { kind: "preview"; image: string; left: number; limit: number }
  | { kind: "signin" | "underage" | "consent" | "expired" | "ineligible" | "invalid" | "photo" | "duplicate" | "unavailable" }
  | { kind: "limit"; limit: number };

type Deps = { generate?: GenerateImage; garment?: (url: string) => Promise<ImageData>; now?: Date };

/**
 * One preview. Every permission is checked before the photo is opened and again
 * after the AI answers, so consent withdrawn or an account closed meanwhile
 * discards the result. The photo and the preview live only in this function's
 * memory: neither is written to the database, file storage or a log.
 */
export async function createPreview(customerId: string | null, raw: unknown, photo: Buffer, deps: Deps = {}): Promise<PreviewResult> {
  const { generate = generateImageFor("try_on"), garment = fetchGarment, now = new Date() } = deps;
  const allowed = async (): Promise<"signin" | "underage" | "consent" | null> => {
    const who = await eligibility(customerId, now);
    if (who !== "ok") return who === "guest" ? "signin" : "underage";
    const c = await getDb().customer.findUnique({ where: { id: customerId! }, select: { tryOnConsentAt: true } });
    return c?.tryOnConsentAt ? null : "consent";
  };

  const refused = await allowed();
  if (refused) return { kind: refused };
  const id = customerId!;
  const parsed = previewInput.safeParse(raw);
  if (!parsed.success) return { kind: "invalid" };
  const { slug, sku, customColour, requestKey, viewer } = parsed.data;
  if (viewer !== viewerKey(id)) return { kind: "expired" };

  const found = await findEligible(id, slug);
  const variant = found?.item.variants.find((v) => v.sku === sku);
  if (!found || !variant) return { kind: "ineligible" };
  const shade = customColour && customColour !== variant.colour ? customColour : null;
  if (shade && !(found.item.customColours && (found.item.customColours.includes(shade) || isShade(shade)))) return { kind: "invalid" };

  // Paused or switched off: the photo is never opened.
  if (!(await aiAvailable("try_on"))) return { kind: "unavailable" };
  const person = await preparePhoto(photo);
  if (!person) return { kind: "photo" };

  const slot = await reserveTryOn(id, requestKey, now);
  if (slot === "duplicate") return { kind: "duplicate" };
  if (slot === "limit") return { kind: "limit", limit: (await tryOnRemaining(id, now)).limit };
  try {
    const result = await generate({
      prompt: drapePrompt({ productType: found.productType, shade }),
      images: [person, await garment(found.garmentKeys.get(sku)!)],
    });
    const late = await allowed();
    if (late) {
      await release(id, requestKey);
      return { kind: late };
    }
    // Re-encoded in memory so the reply stays small whatever the model returns.
    const small = await sharp(Buffer.from(result.data, "base64")).resize(1200, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    await settle(id, requestKey);
    return { kind: "preview", image: `data:image/jpeg;base64,${small.toString("base64")}`, ...(await tryOnRemaining(id, now)) };
  } catch {
    // The reason is not logged: it could carry parts of the request.
    await release(id, requestKey);
    return { kind: "unavailable" };
  }
}

import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { weaverHref } from "@/modules/content/links";
import { termsInUse } from "@/modules/content/nav";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { getPolicy } from "@/modules/pricing/policy";
import { promisedDate } from "@/modules/pricing/quote";
import { isMember } from "@/modules/loyalty/membership";
import { getProduct } from "@/modules/storefront/product";
import {
  MAX_QUANTITY,
  STITCH_KEYS,
  configKey,
  lineConfigSchema,
  stitchOptionsSchema,
  priceLine,
  stitchingStillOffered,
  stitchingSummary,
  type LineConfig,
  type StitchChoice,
  type StitchOptions,
} from "./config";
import { isShade } from "./shade";

export type AddInput = {
  slug: string;
  sku: string;
  stitching: StitchChoice | null;
  customColour: string | null;
  quantity: number;
  /** The saved piece this came from: it leaves the wishlist in the same transaction. */
  wishlistItemId?: string;
};

/** "stale": the bag changed since the shopper last saw it (another tab, or a double press). Nothing was done. */
export type CartFailure = "unavailable" | "invalid" | "limit" | "not_found" | "stale";
export type CartOutcome = { ok: true } | { ok: false; reason: CartFailure };

/**
 * Lock the shopper's row so two tabs changing the bag at once take turns, then
 * run the change and move the bag's version on, all in one transaction (LLD section 3).
 */
export async function inBagTransaction<T>(customerId: string, change: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    const result = await change(tx);
    await tx.customer.update({ where: { id: customerId }, data: { cartVersion: { increment: 1 } } });
    return result;
  });
}

/**
 * Inside a bag transaction: is the bag still at the version the shopper's screen showed?
 * One change per version also makes a repeated press harmless: the second finds the version moved on.
 */
export async function bagIsCurrent(tx: Prisma.TransactionClient, customerId: string, expected: number | undefined): Promise<boolean> {
  if (expected === undefined) return true;
  const row = await tx.customer.findUnique({ where: { id: customerId }, select: { cartVersion: true } });
  return row !== null && row.cartVersion === BigInt(expected);
}

/** Checks the choices against what the product really offers. A forged request for an option it lacks is refused. */
export function validate(product: NonNullable<Awaited<ReturnType<typeof getProduct>>>, input: AddInput): LineConfig | null {
  let stitching: StitchChoice | null = null;
  if (input.stitching) {
    const offered = product.stitching;
    if (!offered) return null;
    stitching = {};
    for (const key of STITCH_KEYS) {
      const options = offered[key];
      const chosen = input.stitching[key];
      if (options.length === 0) continue;
      if (!chosen || !options.includes(chosen)) return null;
      stitching[key] = chosen;
    }
  }
  const colour = input.customColour?.trim() || null;
  if (colour) {
    const variant = product.variants.find((v) => v.sku === input.sku);
    // A palette name, or any shade from the picker or a reference photo.
    if (!product.customColours || !(product.customColours.includes(colour) || isShade(colour)) || colour === variant?.colour) return null;
  }
  return { stitching, customColour: colour };
}

/** Add a product as configured. The same choices add to the existing line; different choices make a new one. */
export async function addLine(customerId: string, input: AddInput): Promise<CartOutcome> {
  const product = await getProduct(input.slug, await isMember(customerId));
  const variant = product?.variants.find((v) => v.sku === input.sku);
  if (!product || !variant) return { ok: false, reason: "unavailable" };
  const config = validate(product, input);
  if (!config) return { ok: false, reason: "invalid" };
  // Each stitched addition is a line of its own, because measurements are asked per
  // line and two people's sets must stay apart. Its quantity can still be raised.
  const key = config.stitching ? `${configKey(config)}|set:${randomUUID()}` : configKey(config);

  return inBagTransaction(customerId, async (tx) => {
    const where = { customerId_variantId_configKey: { customerId, variantId: variant.id, configKey: key } };
    const existing = await tx.cartLine.findUnique({ where });
    if (existing) {
      if (existing.quantity + input.quantity > MAX_QUANTITY) return { ok: false, reason: "limit" } as const;
      await tx.cartLine.update({ where, data: { quantity: { increment: input.quantity } } });
    } else {
      await tx.cartLine.create({
        data: {
          customerId,
          variantId: variant.id,
          configKey: key,
          configSnapshot: config,
          quantity: input.quantity,
          // Remembered so the bag can say if the price changes before purchase.
          firstPricePaise: BigInt(variant.pricePaise),
        },
      });
    }
    if (input.wishlistItemId) await tx.wishlistItem.deleteMany({ where: { id: input.wishlistItemId, customerId, productId: product.id } });
    return { ok: true } as const;
  });
}

/**
 * Add several ready-made pieces at once, each as its own plain line, all in one
 * transaction: either every piece is added or none is. A piece already in the bag
 * gets one more unit. Used by the lookbook, where nothing is stitched or recoloured.
 */
export async function addPlainLines(customerId: string, items: { variantId: string; pricePaise: number }[]): Promise<CartOutcome> {
  const config: LineConfig = { stitching: null, customColour: null };
  const key = configKey(config);
  return inBagTransaction(customerId, async (tx) => {
    for (const item of items) {
      const where = { customerId_variantId_configKey: { customerId, variantId: item.variantId, configKey: key } };
      const existing = await tx.cartLine.findUnique({ where });
      if (existing) {
        if (existing.quantity + 1 > MAX_QUANTITY) throw new BagLimit();
        await tx.cartLine.update({ where, data: { quantity: { increment: 1 } } });
      } else {
        await tx.cartLine.create({
          data: { customerId, variantId: item.variantId, configKey: key, configSnapshot: config, quantity: 1, firstPricePaise: BigInt(item.pricePaise) },
        });
      }
    }
    return { ok: true } as const;
  }).catch((error: unknown) => {
    if (error instanceof BagLimit) return { ok: false, reason: "limit" } as const;
    throw error;
  });
}

/** Thrown inside the transaction so that nothing is kept when one piece is over the limit. */
class BagLimit extends Error {}

/** Set a line's quantity. The line must belong to this shopper; another shopper's line looks like a missing one. */
export async function setQuantity(customerId: string, lineId: string, quantity: number, expected?: number): Promise<CartOutcome> {
  if (quantity < 1 || quantity > MAX_QUANTITY) return { ok: false, reason: "limit" };
  return inBagTransaction(customerId, async (tx) => {
    if (!(await bagIsCurrent(tx, customerId, expected))) return { ok: false, reason: "stale" } as const;
    const { count } = await tx.cartLine.updateMany({ where: { id: lineId, customerId }, data: { quantity } });
    return count === 1 ? ({ ok: true } as const) : ({ ok: false, reason: "not_found" } as const);
  });
}

export async function removeLine(customerId: string, lineId: string, expected?: number): Promise<CartOutcome> {
  return inBagTransaction(customerId, async (tx) => {
    if (!(await bagIsCurrent(tx, customerId, expected))) return { ok: false, reason: "stale" } as const;
    const { count } = await tx.cartLine.deleteMany({ where: { id: lineId, customerId } });
    return count === 1 ? ({ ok: true } as const) : ({ ok: false, reason: "not_found" } as const);
  });
}

/** What Undo sends back to put a removed or saved-for-later line where it was. */
export type LineSnapshot = { variantId: string; configKey: string; config: LineConfig; quantity: number };

/**
 * Undo. The line comes back with the same choices and key, so two measurement sets stay apart.
 * Nothing here is trusted for price: the variant is read again and its price today is the one remembered.
 * `fromSaved` also takes the line back out of the wishlist, where "Save for later" had put it.
 */
export async function restoreLine(customerId: string, snap: LineSnapshot, fromSaved: boolean, expected?: number): Promise<CartOutcome> {
  const variant = await getDb().variant.findFirst({ where: { id: snap.variantId, active: true }, select: { id: true, sku: true, productId: true, pricePaise: true } });
  if (!variant) return { ok: false, reason: "unavailable" };
  return inBagTransaction(customerId, async (tx) => {
    if (!(await bagIsCurrent(tx, customerId, expected))) return { ok: false, reason: "stale" } as const;
    const where = { customerId_variantId_configKey: { customerId, variantId: variant.id, configKey: snap.configKey } };
    const existing = await tx.cartLine.findUnique({ where });
    if ((existing?.quantity ?? 0) + snap.quantity > MAX_QUANTITY) return { ok: false, reason: "limit" } as const;
    if (existing) await tx.cartLine.update({ where, data: { quantity: { increment: snap.quantity } } });
    else {
      await tx.cartLine.create({
        data: { customerId, variantId: variant.id, configKey: snap.configKey, configSnapshot: snap.config, quantity: snap.quantity, firstPricePaise: variant.pricePaise },
      });
    }
    if (fromSaved) {
      const saved = { customerId_productId_configKey: { customerId, productId: variant.productId, configKey: `${variant.sku}|${snap.configKey}` } };
      const entry = await tx.wishlistItem.findUnique({ where: saved });
      if (entry && entry.quantity > snap.quantity) await tx.wishlistItem.update({ where: saved, data: { quantity: { decrement: snap.quantity } } });
      else if (entry) await tx.wishlistItem.delete({ where: saved });
    }
    return { ok: true } as const;
  });
}

/**
 * The shopper has seen the new prices and wants to go on: today's prices become the ones
 * remembered, so the warning goes and checkout opens. Only this shopper's lines change.
 */
export async function acceptPrices(customerId: string, expected?: number): Promise<CartOutcome> {
  return inBagTransaction(customerId, async (tx) => {
    if (!(await bagIsCurrent(tx, customerId, expected))) return { ok: false, reason: "stale" } as const;
    const rows = await tx.cartLine.findMany({ where: { customerId }, include: { variant: { select: { pricePaise: true } } } });
    for (const row of rows) {
      if (row.firstPricePaise !== row.variant.pricePaise) await tx.cartLine.update({ where: { id: row.id }, data: { firstPricePaise: row.variant.pricePaise } });
    }
    return { ok: true } as const;
  });
}

/** Units in the bag, for the header. */
export async function getBagCount(customerId: string): Promise<number> {
  const sum = await getDb().cartLine.aggregate({ where: { customerId }, _sum: { quantity: true } });
  return sum._sum.quantity ?? 0;
}

export type CartLineView = {
  id: string;
  name: string;
  href: string;
  maker: { name: string; href: string } | null;
  image: Picture | null;
  colour: string;
  size: string;
  stitching: string;
  customColour: string | null;
  /** Where the studio reopens this line; null for a plain line, which has nothing to edit. */
  editHref: string | null;
  /** Whether measurements are saved on the line. */
  measured: boolean;
  quantity: number;
  unitPaise: number;
  totalPaise: number;
  madeToOrder: boolean;
  deliveryLabel: string;
  /** Cannot be bought now: withdrawn, or an option it no longer offers. Left out of the total. */
  unavailable: boolean;
  /** Set when the price differs from the one when the line was added. */
  priceChange: { wasPaise: number; nowPaise: number } | null;
  /** "Kanjeevaram silk · Tamil Nadu", the line above the name. */
  origin: string;
  fabric: string;
  /** One unit's parts, so the line can say what it is made of. */
  basePaise: number;
  stitchingPaise: number;
  customColourPaise: number;
  /** What Undo needs to put this line back. */
  snapshot: LineSnapshot;
  /** What the Edit dialog may change on this line; null when the piece offers nothing to edit. */
  edit: LineEdit | null;
};

export type LineEdit = {
  /** The blouse choices the maker offers; null when the piece is not stitched to order. */
  stitchingOffered: StitchOptions | null;
  /** The custom colours on offer; null when the piece cannot be recoloured. */
  colours: string[] | null;
  stitching: StitchChoice | null;
  customColour: string | null;
  /** Saved measurements exist, so stitching can be changed here; otherwise the studio must ask for them. */
  hasMeasurements: boolean;
  studioHref: string;
};

export type CartView = {
  lines: CartLineView[];
  units: number;
  subtotalPaise: number;
  /** The latest delivery date among the available lines; null when none. */
  deliveryLabel: string | null;
  /** The parts of the subtotal, for the summary. Lines that cannot be bought are left out. */
  productsPaise: number;
  stitchingPaise: number;
  customColourPaise: number;
  blocked: boolean;
  /** The products and weaves in the bag, so suggestions can leave them out and lean towards the weave. */
  productIds: string[];
  weaves: string[];
  /** The bag's version when this was read. A change names it, so an old screen cannot overwrite a newer bag. */
  version: number;
  /** A price moved since the shopper added the piece: they must accept it before checkout. */
  needsReview: boolean;
};

function lineEdit(
  product: { stitchingAllowed: boolean; stitchingOptions: unknown; customColourAllowed: boolean },
  palette: string[],
  config: LineConfig,
  studioHref: string,
): LineEdit | null {
  const offered = product.stitchingAllowed ? stitchOptionsSchema.safeParse(product.stitchingOptions) : null;
  const stitchingOffered = offered?.success ? offered.data : null;
  const colours = product.customColourAllowed ? palette : null;
  if (!stitchingOffered && !colours) return null;
  return { stitchingOffered, colours, stitching: config.stitching, customColour: config.customColour, hasMeasurements: Boolean(config.measurements), studioHref };
}

/** The whole bag, priced now from current prices and settings. Prices are never read from the saved line. */
export async function getCart(customerId: string): Promise<CartView> {
  const db = getDb();
  const [rows, policy] = await Promise.all([
    db.cartLine.findMany({
      where: { customerId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: {
        variant: {
          include: {
            images: { orderBy: coverFirst, take: 1 },
            product: {
              include: {
                weaver: { select: { name: true, slug: true } },
                images: { where: { variantId: null }, orderBy: coverFirst, take: 1 },
              },
            },
          },
        },
      },
    }),
    getPolicy(),
  ]);

  const [member, owner] = await Promise.all([isMember(customerId), db.customer.findUnique({ where: { id: customerId }, select: { cartVersion: true } })]);
  const now = new Date();
  const palette = rows.some((r) => r.variant.product.customColourAllowed) ? (await termsInUse("COLOUR")).map((t) => t.name) : [];
  let latestDays = 0;
  let units = 0;
  let subtotalPaise = 0;
  let blocked = false;
  let needsReview = false;
  let productsPaise = 0;
  let stitchingPaise = 0;
  let customColourPaise = 0;

  const lines = rows.map((row): CartLineView => {
    const { variant } = row;
    const { product } = variant;
    const parsed = lineConfigSchema.safeParse(row.configSnapshot);
    const config: LineConfig = parsed.success ? parsed.data : { stitching: null, customColour: null };
    const unavailable =
      !parsed.success ||
      !variant.active ||
      product.status !== "PUBLISHED" ||
      (product.memberOnly && !member) ||
      (config.stitching !== null && (!product.stitchingAllowed || !stitchingStillOffered(config.stitching, product.stitchingOptions))) ||
      (config.customColour !== null && !product.customColourAllowed);

    const nowPaise = Number(variant.pricePaise);
    const price = priceLine(nowPaise, config, row.quantity, policy);
    const cover = variant.images[0] ?? product.images[0];
    const wasPaise = Number(row.firstPricePaise);

    units += row.quantity;
    if (unavailable) blocked = true;
    else {
      if (Number(row.firstPricePaise) !== nowPaise) needsReview = true;
      productsPaise += price.quote.basePaise * row.quantity;
      stitchingPaise += price.quote.stitchingPaise * row.quantity;
      customColourPaise += price.quote.customColourPaise * row.quantity;
      subtotalPaise += price.totalPaise;
      latestDays = Math.max(latestDays, price.quote.days);
    }

    return {
      id: row.id,
      name: product.name,
      href: `/products/${product.slug}?variant=${encodeURIComponent(variant.sku)}`,
      maker: product.weaver ? { name: product.weaver.name, href: weaverHref(product.weaver.slug) } : null,
      image: toPicture(cover, "cart"),
      colour: variant.colour,
      size: variant.size,
      stitching: stitchingSummary(config.stitching),
      customColour: config.customColour,
      editHref:
        product.stitchingAllowed || product.customColourAllowed
          ? `/products/${product.slug}/customise?variant=${encodeURIComponent(variant.sku)}&line=${row.id}`
          : null,
      measured: Boolean(config.measurements),
      quantity: row.quantity,
      unitPaise: price.unitPaise,
      totalPaise: price.totalPaise,
      madeToOrder: config.stitching !== null || config.customColour !== null,
      deliveryLabel: promisedDate(now, price.quote.days).label,
      unavailable,
      priceChange: wasPaise !== nowPaise ? { wasPaise, nowPaise } : null,
      origin: [product.weave, product.state].filter(Boolean).join(" · "),
      fabric: product.fabric ?? "",
      basePaise: price.quote.basePaise,
      stitchingPaise: price.quote.stitchingPaise,
      customColourPaise: price.quote.customColourPaise,
      snapshot: { variantId: variant.id, configKey: row.configKey, config, quantity: row.quantity },
      edit: lineEdit(product, palette, config, `/products/${product.slug}/customise?variant=${encodeURIComponent(variant.sku)}&line=${row.id}`),
    };
  });

  return {
    lines,
    units,
    subtotalPaise,
    deliveryLabel: latestDays > 0 ? promisedDate(now, latestDays).label : null,
    productsPaise,
    stitchingPaise,
    customColourPaise,
    blocked,
    version: Number(owner?.cartVersion ?? 0n),
    productIds: [...new Set(rows.map((r) => r.variant.productId))],
    weaves: [...new Set(rows.flatMap((r) => (r.variant.product.weave ? [r.variant.product.weave] : [])))],
    needsReview,
  };
}

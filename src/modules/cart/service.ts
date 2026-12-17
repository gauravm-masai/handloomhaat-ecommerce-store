import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { weaverHref } from "@/modules/content/links";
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
  priceLine,
  stitchingStillOffered,
  stitchingSummary,
  type LineConfig,
  type StitchChoice,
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

export type CartFailure = "unavailable" | "invalid" | "limit" | "not_found";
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
export async function setQuantity(customerId: string, lineId: string, quantity: number): Promise<CartOutcome> {
  if (quantity < 1 || quantity > MAX_QUANTITY) return { ok: false, reason: "limit" };
  return inBagTransaction(customerId, async (tx) => {
    const { count } = await tx.cartLine.updateMany({ where: { id: lineId, customerId }, data: { quantity } });
    return count === 1 ? ({ ok: true } as const) : ({ ok: false, reason: "not_found" } as const);
  });
}

export async function removeLine(customerId: string, lineId: string): Promise<CartOutcome> {
  return inBagTransaction(customerId, async (tx) => {
    const { count } = await tx.cartLine.deleteMany({ where: { id: lineId, customerId } });
    return count === 1 ? ({ ok: true } as const) : ({ ok: false, reason: "not_found" } as const);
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
};

export type CartView = {
  lines: CartLineView[];
  units: number;
  subtotalPaise: number;
  /** The latest delivery date among the available lines; null when none. */
  deliveryLabel: string | null;
  blocked: boolean;
};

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

  const member = await isMember(customerId);
  const now = new Date();
  let latestDays = 0;
  let units = 0;
  let subtotalPaise = 0;
  let blocked = false;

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
    };
  });

  return {
    lines,
    units,
    subtotalPaise,
    deliveryLabel: latestDays > 0 ? promisedDate(now, latestDays).label : null,
    blocked,
  };
}

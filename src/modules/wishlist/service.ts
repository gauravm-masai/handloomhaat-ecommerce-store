import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { coverFirst } from "@/modules/catalog/cover";
import { productsFor } from "@/modules/catalog/visibility";
import { MAX_QUANTITY, configKey, lineConfigSchema, priceLine, stitchingStillOffered, stitchingSummary, type LineConfig } from "@/modules/cart/config";
import { bagIsCurrent, inBagTransaction, validate } from "@/modules/cart/service";
import { weaverHref } from "@/modules/content/links";
import { isMember } from "@/modules/loyalty/membership";
import { getPolicy } from "@/modules/pricing/policy";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { getProduct } from "@/modules/storefront/product";

// Every function takes the shopper's ID from the session and filters by it, so
// another shopper's entry looks exactly like one that does not exist.

const PLAIN: LineConfig = { stitching: null, customColour: null };

/** What Undo sends back to put a removed entry where it was. */
export type RemovedEntry = {
  productId: string;
  variantId: string | null;
  configKey: string;
  config: LineConfig | null;
  quantity: number;
  savedPricePaise: number | null;
  savedAt: string;
};

type Row = Prisma.WishlistItemGetPayload<object>;

const toRemoved = (row: Row): RemovedEntry => {
  const config = lineConfigSchema.safeParse(row.configSnapshot);
  return {
    productId: row.productId,
    variantId: row.variantId,
    configKey: row.configKey,
    config: config.success ? config.data : null,
    quantity: row.quantity,
    savedPricePaise: row.savedPricePaise === null ? null : Number(row.savedPricePaise),
    savedAt: row.createdAt.toISOString(),
  };
};

/** The products with a heart filled, and how many entries the list holds. */
export async function getSaved(customerId: string): Promise<{ productIds: string[]; count: number }> {
  const rows = await getDb().wishlistItem.findMany({ where: { customerId }, select: { productId: true } });
  return { productIds: [...new Set(rows.map((r) => r.productId))], count: rows.length };
}

/** Save a product the shopper may see. Saving one already saved changes nothing. */
export async function saveProduct(customerId: string, productId: string): Promise<boolean> {
  const db = getDb();
  const visible = await db.product.findFirst({
    where: { ...productsFor(await isMember(customerId)), id: productId },
    select: { variants: { where: { active: true }, select: { pricePaise: true }, orderBy: { pricePaise: "asc" }, take: 1 } },
  });
  if (!visible || visible.variants.length === 0) return false;
  if (await db.wishlistItem.findFirst({ where: { customerId, productId }, select: { id: true } })) return true;
  await db.wishlistItem.createMany({
    data: [{ customerId, productId, savedPricePaise: visible.variants[0].pricePaise }],
    skipDuplicates: true,
  });
  return true;
}

/** Take a product's heart away: every entry for it, returned so Undo can restore them. */
export async function removeProduct(customerId: string, productId: string): Promise<RemovedEntry[]> {
  return getDb().$transaction(async (tx) => {
    const rows = await tx.wishlistItem.findMany({ where: { customerId, productId } });
    await tx.wishlistItem.deleteMany({ where: { customerId, productId } });
    return rows.map(toRemoved);
  });
}

/** Remove one entry. Null when it is not this shopper's, or already gone. */
export async function removeEntry(customerId: string, id: string): Promise<RemovedEntry | null> {
  return getDb().$transaction(async (tx) => {
    const row = await tx.wishlistItem.findFirst({ where: { id, customerId } });
    if (!row) return null;
    await tx.wishlistItem.deleteMany({ where: { id, customerId } });
    return toRemoved(row);
  });
}

/** Undo. The choices are checked again when the piece is moved to the bag, so nothing here is trusted for price. */
export async function restoreEntries(customerId: string, entries: RemovedEntry[]): Promise<boolean> {
  const db = getDb();
  const variants = await db.variant.findMany({
    where: { id: { in: entries.flatMap((e) => (e.variantId ? [e.variantId] : [])) } },
    select: { id: true, productId: true },
  });
  const products = await db.product.findMany({ where: { id: { in: entries.map((e) => e.productId) } }, select: { id: true } });
  const now = Date.now();
  const data = entries
    .filter((e) => products.some((p) => p.id === e.productId))
    .map((e) => ({
      customerId,
      productId: e.productId,
      variantId: variants.find((v) => v.id === e.variantId && v.productId === e.productId)?.id ?? null,
      configKey: e.configKey,
      configSnapshot: e.config ?? undefined,
      quantity: e.quantity,
      savedPricePaise: e.savedPricePaise === null ? null : BigInt(e.savedPricePaise),
      createdAt: new Date(Math.min(now, Date.parse(e.savedAt))),
    }));
  await db.wishlistItem.createMany({ data, skipDuplicates: true });
  return data.length > 0;
}

export type WishlistChoice = { sku: string; colour: string; size: string; unitPaise: number };

export type WishlistEntry =
  /** Withdrawn, or not for this shopper: nothing about it is shown. It can only be removed. */
  | { id: string; hidden: true }
  | {
      id: string;
      hidden: false;
      productId: string;
      slug: string;
      name: string;
      href: string;
      category: string;
      weave: string;
      state: string;
      fabric: string;
      description: string;
      maker: { name: string; href: string } | null;
      image: Picture | null;
      colour: string;
      size: string;
      stitching: string;
      customColour: string | null;
      quantity: number;
      /** One unit with its fees, at today's price. */
      unitPaise: number;
      priceFrom: boolean;
      /** Set when the price differs from the one when the piece was saved. */
      wasPaise: number | null;
      /** Its saved size or options are no longer offered. */
      unavailable: boolean;
      /** The exact variants that can go to the bag from here: one when already chosen. */
      choices: WishlistChoice[];
      /** The product page offers stitching or a custom colour. */
      customisable: boolean;
    };

/** The list, newest first, priced now from current prices and settings. */
export async function getWishlist(customerId: string): Promise<WishlistEntry[]> {
  const member = await isMember(customerId);
  const [rows, policy] = await Promise.all([
    getDb().wishlistItem.findMany({
      where: { customerId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: {
        product: {
          include: {
            weaver: { select: { name: true, slug: true } },
            category: { include: { parent: true } },
            variants: { where: { active: true }, orderBy: [{ colour: "asc" }, { createdAt: "asc" }], include: { images: { orderBy: coverFirst, take: 1 } } },
            images: { where: { variantId: null }, orderBy: coverFirst, take: 1 },
          },
        },
      },
    }),
    getPolicy(),
  ]);

  return rows.map((row): WishlistEntry => {
    const { product } = row;
    if (product.status !== "PUBLISHED" || (product.memberOnly && !member) || product.variants.length === 0) {
      return { id: row.id, hidden: true };
    }
    const parsed = lineConfigSchema.safeParse(row.configSnapshot);
    const config = parsed.success ? parsed.data : PLAIN;
    const chosen = row.variantId ? product.variants.find((v) => v.id === row.variantId) : undefined;
    const unavailable =
      (row.configKey !== "" && !chosen) ||
      (config.stitching !== null && (!product.stitchingAllowed || !stitchingStillOffered(config.stitching, product.stitchingOptions))) ||
      (config.customColour !== null && !product.customColourAllowed);

    const offered = chosen ? [chosen] : product.variants;
    const choices = offered.map((v) => ({ sku: v.sku, colour: v.colour, size: v.size, unitPaise: priceLine(Number(v.pricePaise), config, 1, policy).unitPaise }));
    const unitPaise = Math.min(...choices.map((c) => c.unitPaise));
    const was = row.savedPricePaise === null ? null : Number(row.savedPricePaise);
    const colours = new Set(offered.map((v) => v.colour));

    return {
      id: row.id,
      hidden: false,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      href: `/products/${product.slug}?${new URLSearchParams({ ...(chosen ? { variant: chosen.sku } : {}), wishlist: row.id })}`,
      category: product.category?.parent?.name ?? product.category?.name ?? "",
      weave: product.weave ?? "",
      state: product.state ?? "",
      fabric: product.fabric ?? "",
      description: product.description ?? "",
      maker: product.weaver ? { name: product.weaver.name, href: weaverHref(product.weaver.slug) } : null,
      image: toPicture(chosen?.images[0] ?? product.images[0] ?? product.variants[0].images[0], "wishlist"),
      colour: colours.size === 1 ? [...colours][0] : "",
      size: chosen?.size ?? "",
      stitching: stitchingSummary(config.stitching),
      customColour: config.customColour,
      quantity: row.quantity,
      unitPaise,
      priceFrom: choices.some((c) => c.unitPaise !== unitPaise),
      wasPaise: !unavailable && was !== null && was !== unitPaise ? was : null,
      unavailable,
      choices: unavailable ? [] : choices,
      customisable: product.stitchingAllowed || product.customColourAllowed,
    };
  });
}

export type MoveOutcome =
  | { ok: true }
  | { ok: false; reason: "unavailable" | "choose" | "limit" | "not_found" }
  | { ok: false; reason: "price"; unitPaise: number };

/**
 * Wishlist to bag in one transaction: the bag line is written and the saved entry
 * removed together, or neither. A second click finds no entry and adds nothing.
 * `expectedPaise` is the price the shopper saw; if it has changed they are asked again.
 */
export async function moveToBag(customerId: string, input: { id: string; sku: string | null; expectedPaise: number }): Promise<MoveOutcome> {
  const where = { id: input.id, customerId };
  const found = await getDb().wishlistItem.findFirst({ where, include: { product: { select: { slug: true } }, variant: { select: { sku: true } } } });
  if (!found) return { ok: false, reason: "not_found" };
  const [product, policy] = await Promise.all([getProduct(found.product.slug, await isMember(customerId)), getPolicy()]);
  if (!product || (found.configKey !== "" && !found.variant)) return { ok: false, reason: "unavailable" };

  // A saved choice wins. Otherwise the shopper must have chosen, unless only one variant is sold.
  const sku = found.variant?.sku ?? input.sku ?? (product.variants.length === 1 ? product.variants[0].sku : null);
  if (!sku) return { ok: false, reason: "choose" };
  const variant = product.variants.find((v) => v.sku === sku);
  if (!variant) return { ok: false, reason: "unavailable" };
  const parsed = lineConfigSchema.safeParse(found.configSnapshot);
  const saved = parsed.success ? parsed.data : PLAIN;
  const config = validate(product, { slug: product.slug, sku, quantity: found.quantity, ...saved });
  if (!config) return { ok: false, reason: "unavailable" };
  const unitPaise = priceLine(variant.pricePaise, config, 1, policy).unitPaise;
  if (unitPaise !== input.expectedPaise) return { ok: false, reason: "price", unitPaise };

  // A line that came from the bag keeps its own key, so two measurement sets stay apart.
  const key = found.configKey === "" ? configKey(config) : found.configKey.slice(sku.length + 1);

  return inBagTransaction(customerId, async (tx): Promise<MoveOutcome> => {
    const row = await tx.wishlistItem.findFirst({ where });
    if (!row) return { ok: false, reason: "not_found" };
    const line = { customerId_variantId_configKey: { customerId, variantId: variant.id, configKey: key } };
    const existing = await tx.cartLine.findUnique({ where: line });
    if ((existing?.quantity ?? 0) + row.quantity > MAX_QUANTITY) return { ok: false, reason: "limit" };
    if (existing) await tx.cartLine.update({ where: line, data: { quantity: { increment: row.quantity } } });
    else {
      await tx.cartLine.create({
        data: { customerId, variantId: variant.id, configKey: key, configSnapshot: config, quantity: row.quantity, firstPricePaise: BigInt(variant.pricePaise) },
      });
    }
    await tx.wishlistItem.delete({ where: { id: row.id } });
    return { ok: true };
  });
}

/** Bag to wishlist in one transaction, keeping the size, choices and quantity. */
export async function moveToWishlist(customerId: string, lineId: string, expected?: number): Promise<{ ok: true } | { ok: false; reason: "limit" | "not_found" | "stale" }> {
  const policy = await getPolicy();
  return inBagTransaction(customerId, async (tx) => {
    if (!(await bagIsCurrent(tx, customerId, expected))) return { ok: false, reason: "stale" } as const;
    const line = await tx.cartLine.findFirst({ where: { id: lineId, customerId }, include: { variant: true } });
    if (!line) return { ok: false, reason: "not_found" } as const;
    const parsed = lineConfigSchema.safeParse(line.configSnapshot);
    const config = parsed.success ? parsed.data : PLAIN;
    const { productId, sku } = line.variant;
    const where = { customerId_productId_configKey: { customerId, productId, configKey: `${sku}|${line.configKey}` } };
    const existing = await tx.wishlistItem.findUnique({ where });
    if ((existing?.quantity ?? 0) + line.quantity > MAX_QUANTITY) return { ok: false, reason: "limit" } as const;
    if (existing) await tx.wishlistItem.update({ where, data: { quantity: { increment: line.quantity } } });
    else {
      // A plain heart for this product holds no choices, so the configured entry takes its place.
      await tx.wishlistItem.deleteMany({ where: { customerId, productId, configKey: "" } });
      await tx.wishlistItem.create({
        data: {
          customerId,
          productId,
          variantId: line.variantId,
          configKey: `${sku}|${line.configKey}`,
          configSnapshot: config,
          quantity: line.quantity,
          savedPricePaise: BigInt(priceLine(Number(line.variant.pricePaise), config, 1, policy).unitPaise),
        },
      });
    }
    await tx.cartLine.delete({ where: { id: line.id } });
    return { ok: true } as const;
  });
}

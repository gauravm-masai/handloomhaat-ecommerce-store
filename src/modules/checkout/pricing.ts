import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { lineConfigSchema, priceLine, type LineConfig } from "@/modules/cart/config";
import { promisedDate, type PricingPolicy } from "@/modules/pricing/quote";
import { thumbnailKey } from "@/modules/storefront/picture";
import { includedTaxPaise, shareInRupees } from "./tax";

/** The thumbnail kept on an order line, so order history shows it even after the product changes. */
const thumbnailOf = (image: { baseKey: string; kinds: string[] } | undefined): string | null =>
  image && image.kinds.includes("THUMBNAIL") ? thumbnailKey(image) : null;

export type PricedLine = {
  cartLineId: string;
  lineNumber: number;
  variantId: string;
  productId: string;
  weaverId: string;
  sku: string;
  name: string;
  weaverName: string;
  weave: string;
  state: string;
  fabric: string;
  colour: string;
  size: string;
  imageKey: string | null;
  config: LineConfig;
  sleeveless: boolean;
  quantity: number;
  /** Base price of one unit, tax included. */
  unitBasePaise: number;
  /** Fees for the whole quantity. */
  stitchingPaise: number;
  colourPaise: number;
  totalPaise: number;
  /** The GST inside totalPaise. */
  taxPaise: number;
  days: number;
};

/** Everything that decides what the shopper pays. Two reads of an unchanged bag give the same hash. */
export type Pricing = {
  lines: PricedLine[];
  totalPaise: number;
  taxPaise: number;
  gstBps: number;
  days: number;
  policy: PricingPolicy;
};

export type PricingResult = { ok: true; pricing: Pricing; hash: string } | { ok: false; reason: "empty" | "unavailable" };

/**
 * Prices the shopper's whole bag now, from the database. Used to show the
 * checkout, to freeze a reviewed quote, and again at payment to see whether
 * anything moved. Cart lines hold choices, never prices.
 */
export async function priceBag(db: Prisma.TransactionClient, customerId: string, policy: PricingPolicy, gstBps: number): Promise<PricingResult> {
  const rows = await db.cartLine.findMany({
    where: { customerId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      variant: {
        include: {
          images: { orderBy: { position: "asc" }, take: 1 },
          product: {
            include: {
              weaver: { select: { name: true } },
              images: { where: { variantId: null }, orderBy: { position: "asc" }, take: 1 },
            },
          },
        },
      },
    },
  });
  if (rows.length === 0) return { ok: false, reason: "empty" };

  const lines: PricedLine[] = [];
  for (const [index, row] of rows.entries()) {
    const { variant } = row;
    const { product } = variant;
    const parsed = lineConfigSchema.safeParse(row.configSnapshot);
    // A line that cannot be bought blocks the whole order until it is removed.
    if (
      !parsed.success ||
      !variant.active ||
      product.status !== "PUBLISHED" ||
      product.memberOnly ||
      !product.weaverId ||
      !product.weaver ||
      (parsed.data.stitching !== null && !product.stitchingAllowed) ||
      (parsed.data.customColour !== null && !product.customColourAllowed)
    ) {
      return { ok: false, reason: "unavailable" };
    }
    const config = parsed.data;
    const unit = Number(variant.pricePaise);
    const price = priceLine(unit, config, row.quantity, policy);
    lines.push({
      cartLineId: row.id,
      lineNumber: index + 1,
      variantId: variant.id,
      productId: product.id,
      weaverId: product.weaverId,
      sku: variant.sku,
      name: product.name,
      weaverName: product.weaver.name,
      weave: product.weave ?? "",
      state: product.state ?? "",
      fabric: product.fabric ?? "",
      colour: variant.colour,
      size: variant.size,
      imageKey: thumbnailOf(variant.images[0] ?? product.images[0]),
      config,
      sleeveless: config.stitching?.sleeves?.trim().toLowerCase() === "sleeveless",
      quantity: row.quantity,
      unitBasePaise: unit,
      stitchingPaise: price.quote.stitchingPaise * row.quantity,
      colourPaise: price.quote.customColourPaise * row.quantity,
      totalPaise: price.totalPaise,
      taxPaise: 0,
      days: price.quote.days,
    });
  }

  const totalPaise = lines.reduce((sum, l) => sum + l.totalPaise, 0);
  // Tax is worked out once on the order total, then shared across the lines (LLD section 6).
  const taxPaise = includedTaxPaise(totalPaise, gstBps);
  const shares = shareInRupees(taxPaise, lines.map((l) => l.totalPaise));
  lines.forEach((l, i) => (l.taxPaise = shares[i]));

  const pricing: Pricing = { lines, totalPaise, taxPaise, gstBps, days: Math.max(...lines.map((l) => l.days)), policy };
  return { ok: true, pricing, hash: createHash("sha256").update(JSON.stringify(pricing)).digest("hex") };
}

export const deliveryFor = (pricing: Pricing, from = new Date()) => promisedDate(from, pricing.days);

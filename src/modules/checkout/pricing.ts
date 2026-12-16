import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { lineConfigSchema, priceLine, stitchingStillOffered, type LineConfig } from "@/modules/cart/config";
import { applyBenefits, type BenefitResult, type CodeStatus } from "@/modules/pricing/benefits";
import { promisedDate, type PricingPolicy } from "@/modules/pricing/quote";
import { collectionsOf, loadBenefitSources } from "@/modules/offers/service";
import { thumbnailKey } from "@/modules/storefront/picture";
import { NO_BENEFITS, type BenefitSelection } from "./contracts";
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
  /** Merchandise plus fees, before any benefit. */
  totalPaise: number;
  /** This line's share of the offer, points and gift coupon. */
  discountPaise: number;
  pointsPaise: number;
  couponPaise: number;
  /** What this line costs after benefits, through the payment simulator. */
  paidPaise: number;
  /** The GST inside the price, worked out on the amount after the offer. */
  taxPaise: number;
  days: number;
};

/** The offer, points and gift coupon on a bag, with what each is limited to. Part of the quote, so a change forces a fresh review. */
export type BenefitSummary = {
  selection: BenefitSelection;
  member: boolean;
  membershipId: string | null;
  tier: "SILVER" | "GOLD" | "PLATINUM" | null;
  code: CodeStatus;
  winner: BenefitResult["winner"];
  excluded: BenefitResult["excluded"];
  discountPaise: number;
  pointsPaise: number;
  pointsUsed: number;
  pointsLimit: number;
  pointsAvailable: number;
  pointValuePaise: number;
  couponPaise: number;
  couponLimitPaise: number;
  giftBalancePaise: number;
  giftCouponId: string | null;
};

/** Everything that decides what the shopper pays. Two reads of an unchanged bag give the same hash. */
export type Pricing = {
  lines: PricedLine[];
  /** Merchandise and fees before benefits. */
  grossPaise: number;
  /** What the shopper pays: gross less the offer, points and gift coupon. */
  payablePaise: number;
  benefits: BenefitSummary;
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
export async function priceBag(
  db: Prisma.TransactionClient,
  customerId: string,
  policy: PricingPolicy,
  gstBps: number,
  selection: BenefitSelection = NO_BENEFITS,
  now: Date = new Date(),
): Promise<PricingResult> {
  const sources = await loadBenefitSources(db, customerId, selection.code || null, now);
  const member = sources.member !== null;
  const rows = await db.cartLine.findMany({
    where: { customerId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      variant: {
        include: {
          images: { orderBy: coverFirst, take: 1 },
          product: {
            include: {
              weaver: { select: { name: true } },
              images: { where: { variantId: null }, orderBy: coverFirst, take: 1 },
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
      (product.memberOnly && !member) ||
      !product.weaverId ||
      !product.weaver ||
      (parsed.data.stitching !== null && (!product.stitchingAllowed || !stitchingStillOffered(parsed.data.stitching, product.stitchingOptions))) ||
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
      discountPaise: 0,
      pointsPaise: 0,
      couponPaise: 0,
      paidPaise: price.totalPaise,
      taxPaise: 0,
      days: price.quote.days,
    });
  }

  // One discount, then points, then gift coupon, by the same function the Offers page uses.
  const collections = await collectionsOf(db, lines.map((l) => l.productId));
  const outcome = applyBenefits({
    lines: lines.map((l) => ({
      key: l.cartLineId,
      productId: l.productId,
      collectionIds: collections.get(l.productId) ?? [],
      merchandisePaise: l.unitBasePaise * l.quantity,
      feesPaise: l.stitchingPaise + l.colourPaise,
    })),
    automatic: sources.automatic,
    code: sources.code,
    pointsRequested: selection.points,
    pointsAvailable: sources.member?.pointsAvailable ?? 0,
    pointValuePaise: sources.config.pointValuePaise,
    giftRequested: selection.gift && sources.gift !== null,
    giftBalancePaise: sources.gift?.balancePaise ?? 0,
  });
  for (const l of lines) {
    const b = outcome.lines.find((x) => x.key === l.cartLineId);
    if (!b) continue;
    l.discountPaise = b.discountPaise;
    l.pointsPaise = b.pointsPaise;
    l.couponPaise = b.couponPaise;
    l.paidPaise = l.totalPaise - b.discountPaise - b.pointsPaise - b.couponPaise;
  }

  const grossPaise = lines.reduce((sum, l) => sum + l.totalPaise, 0);
  const payablePaise = lines.reduce((sum, l) => sum + l.paidPaise, 0);
  // GST is worked out on the amount after the offer. Points and the gift coupon are ways of paying and do not reduce it
  // (PRD-07 section 4). It is worked out once on the order, then shared across the lines (LLD section 6).
  const taxPaise = includedTaxPaise(grossPaise - outcome.discountPaise, gstBps);
  const shares = shareInRupees(taxPaise, lines.map((l) => l.totalPaise - l.discountPaise));
  lines.forEach((l, i) => (l.taxPaise = shares[i]));

  const benefits: BenefitSummary = {
    selection,
    member,
    membershipId: sources.member?.membershipId ?? null,
    tier: sources.member?.tier ?? null,
    code: outcome.code,
    winner: outcome.winner,
    excluded: outcome.excluded,
    discountPaise: outcome.discountPaise,
    pointsPaise: outcome.pointsPaise,
    pointsUsed: outcome.pointsUsed,
    pointsLimit: outcome.pointsLimit,
    pointsAvailable: sources.member?.pointsAvailable ?? 0,
    pointValuePaise: sources.config.pointValuePaise,
    couponPaise: outcome.couponPaise,
    couponLimitPaise: outcome.couponLimitPaise,
    giftBalancePaise: sources.gift?.balancePaise ?? 0,
    giftCouponId: sources.gift?.id ?? null,
  };
  const pricing: Pricing = { lines, grossPaise, payablePaise, benefits, taxPaise, gstBps, days: Math.max(...lines.map((l) => l.days)), policy };
  return { ok: true, pricing, hash: createHash("sha256").update(JSON.stringify(pricing)).digest("hex") };
}

export const deliveryFor = (pricing: Pricing, from = new Date()) => promisedDate(from, pricing.days);

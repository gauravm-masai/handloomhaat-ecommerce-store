import { coverFirst } from "@/modules/catalog/cover";
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { getLoyaltyConfig } from "@/modules/loyalty/config";
import { getMemberState, type MemberState } from "@/modules/loyalty/service";
import { couponEndsAt, type LoyaltyConfig } from "@/modules/loyalty/rules";
import { publicProducts } from "@/modules/catalog/visibility";
import { productHref } from "@/modules/content/links";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import type { CodeRejection, OfferRule } from "@/modules/pricing/benefits";
import { normaliseCode, unavailableReason, type OfferFacts, type Viewer } from "./rules";

type Db = Prisma.TransactionClient;

const offerInclude = {
  campaign: { select: { paused: true, startsAt: true, endsAt: true, deletedAt: true, audience: true, minTier: true, name: true } },
  products: { select: { productId: true } },
  collections: { select: { collectionId: true, collection: { select: { slug: true, name: true, memberOnly: true } } } },
} satisfies Prisma.OfferInclude;
type OfferRow = Prisma.OfferGetPayload<{ include: typeof offerInclude }>;

const factsOf = (o: OfferRow): OfferFacts => ({
  active: o.active,
  startsAt: o.startsAt,
  endsAt: o.endsAt,
  audience: o.audience,
  minTier: o.minTier,
  totalLimit: o.totalLimit,
  perCustomerLimit: o.perCustomerLimit,
  campaign: o.campaign,
});

const ruleOf = (o: OfferRow): OfferRule => ({
  id: o.id,
  name: o.name,
  code: o.code,
  type: o.type,
  amountPaise: o.amountPaise === null ? null : Number(o.amountPaise),
  percentBps: o.percentBps,
  maxDiscountPaise: o.maxDiscountPaise === null ? null : Number(o.maxDiscountPaise),
  minSpendPaise: Number(o.minSpendPaise),
  productIds: o.products.map((p) => p.productId),
  collectionIds: o.collections.map((c) => c.collectionId),
});

async function usageOf(db: Db, offerIds: string[], customerId: string | null) {
  if (offerIds.length === 0) return new Map<string, { usedTotal: number; usedByCustomer: number }>();
  const [total, mine] = await Promise.all([
    db.offerRedemption.groupBy({ by: ["offerId"], where: { offerId: { in: offerIds } }, _count: { _all: true } }),
    customerId ? db.offerRedemption.groupBy({ by: ["offerId"], where: { offerId: { in: offerIds }, customerId }, _count: { _all: true } }) : Promise.resolve([]),
  ]);
  const byOffer = new Map(offerIds.map((id) => [id, { usedTotal: 0, usedByCustomer: 0 }]));
  for (const t of total) byOffer.get(t.offerId)!.usedTotal = t._count._all;
  for (const m of mine) byOffer.get(m.offerId)!.usedByCustomer = m._count._all;
  return byOffer;
}

export type BenefitSources = {
  viewer: Viewer;
  member: MemberState | null;
  config: LoyaltyConfig;
  automatic: OfferRule[];
  /** The offer the typed code names, or why it cannot be used; null when no code was typed. */
  code: { offer: OfferRule } | { reason: CodeRejection } | null;
  /** The gift coupon that can pay now, or null. */
  gift: { id: string; balancePaise: number } | null;
};

/**
 * Everything the benefit calculation needs from the database for one shopper at
 * one moment: who they are (tier), the automatic offers they may use, what the
 * typed code means, and what points and gift coupon they can spend. The cart, the
 * checkout and the Offers page all start here, so they agree.
 */
export async function loadBenefitSources(db: Db, customerId: string, codeInput: string | null, now: Date): Promise<BenefitSources> {
  const config = await getLoyaltyConfig();
  const member = await getMemberState(db, customerId, now, config);
  const viewer: Viewer = { signedIn: true, tier: member?.tier ?? null };

  const automaticRows = await db.offer.findMany({
    where: { code: null, active: true, startsAt: { lte: now }, endsAt: { gt: now } },
    include: offerInclude,
    orderBy: { id: "asc" },
  });
  const code = codeInput ? normaliseCode(codeInput) : "";
  // A code may be reused in a later window: the usable one wins, otherwise the newest says why.
  const codeRows = code ? await db.offer.findMany({ where: { code }, include: offerInclude, orderBy: [{ startsAt: "desc" }, { id: "asc" }] }) : [];
  const codeRow = codeRows.find((o) => o.active && o.startsAt <= now && o.endsAt > now) ?? codeRows[0] ?? null;

  const usage = await usageOf(db, [...automaticRows.map((o) => o.id), ...(codeRow ? [codeRow.id] : [])], customerId);
  const none = { usedTotal: 0, usedByCustomer: 0 };
  const automatic = automaticRows.filter((o) => unavailableReason(factsOf(o), viewer, usage.get(o.id) ?? none, now) === null).map(ruleOf);

  let codeResult: BenefitSources["code"] = null;
  if (code) {
    if (!codeRow) codeResult = { reason: "INVALID" };
    else {
      const reason = unavailableReason(factsOf(codeRow), viewer, usage.get(codeRow.id) ?? none, now);
      codeResult = reason ? { reason } : { offer: ruleOf(codeRow) };
    }
  }

  const gift = member?.gift && !member.gift.expired && member.gift.balancePaise > 0 ? { id: member.gift.id, balancePaise: member.gift.balancePaise } : null;
  return { viewer, member, config, automatic, code: codeResult, gift };
}

/** The collections each product belongs to, for offers that cover whole collections. */
export async function collectionsOf(db: Db, productIds: string[]): Promise<Map<string, string[]>> {
  const rows = await db.collectionProduct.findMany({ where: { productId: { in: productIds } }, select: { productId: true, collectionId: true } });
  const map = new Map<string, string[]>(productIds.map((id) => [id, []]));
  for (const r of rows) map.get(r.productId)?.push(r.collectionId);
  return map;
}

/**
 * Takes the usage rows for a confirmed order. A total limit is shared by every
 * shopper, so the offers that have one are locked while it is counted; the
 * lock is taken in ID order so two checkouts cannot wait on each other.
 */
export async function lockLimitedOffers(tx: Db): Promise<void> {
  await tx.$queryRaw`SELECT id FROM offer WHERE total_limit IS NOT NULL ORDER BY id FOR UPDATE`;
}

export async function recordRedemption(tx: Db, input: { offerId: string; orderId: string; customerId: string; discountPaise: number }): Promise<void> {
  // One use per offer and order: repeating the confirmation cannot count twice.
  await tx.offerRedemption.createMany({
    data: [{ offerId: input.offerId, orderId: input.orderId, customerId: input.customerId, discountPaise: BigInt(input.discountPaise) }],
    skipDuplicates: true,
  });
}

// ───────────────────────────── The Offers page ─────────────────────────

export type OfferCard = {
  id: string;
  name: string;
  code: string | null;
  kind: "FIXED" | "PERCENT";
  amountPaise: number | null;
  percentBps: number | null;
  maxDiscountPaise: number | null;
  minSpendPaise: number;
  startsAt: Date;
  endsAt: Date;
  audience: "EVERYONE" | "SIGNED_IN" | "MEMBERS";
  minTier: "SILVER" | "GOLD" | "PLATINUM" | null;
  campaign: string | null;
  /** Collections the offer covers, linked to the shared listing. */
  collections: { slug: string; name: string }[];
  /** A few of the pieces it covers; empty when it covers everything. */
  pieces: { name: string; href: string; image: Picture | null }[];
  coversAll: boolean;
};

/**
 * The offers this visitor may use right now. An offer for members, or for a tier,
 * is not in the result for anyone else, so it cannot be read from a public page.
 */
export async function listOffers(customerId: string | null, now: Date = new Date()): Promise<OfferCard[]> {
  const db = getDb();
  const member = customerId ? await getMemberState(db, customerId, now) : null;
  const viewer: Viewer = { signedIn: customerId !== null, tier: member?.tier ?? null };

  const rows = await db.offer.findMany({ where: { active: true, startsAt: { lte: now }, endsAt: { gt: now } }, include: offerInclude, orderBy: [{ endsAt: "asc" }, { id: "asc" }] });
  const usage = await usageOf(db, rows.map((o) => o.id), customerId);
  const none = { usedTotal: 0, usedByCustomer: 0 };
  const visible = rows.filter((o) => unavailableReason(factsOf(o), viewer, usage.get(o.id) ?? none, now) === null);

  const cards: OfferCard[] = [];
  for (const o of visible) {
    const collectionIds = o.collections.map((c) => c.collectionId);
    const covered = await db.product.findMany({
      where: {
        ...publicProducts,
        ...(o.products.length + collectionIds.length === 0 ? {} : { OR: [{ id: { in: o.products.map((p) => p.productId) } }, { collections: { some: { collectionId: { in: collectionIds } } } }] }),
      },
      orderBy: { code: "asc" },
      take: 4,
      select: { name: true, slug: true, images: { orderBy: coverFirst, take: 1, select: { baseKey: true, kinds: true, altText: true } } },
    });
    cards.push({
      id: o.id,
      name: o.name,
      code: o.code,
      kind: o.type,
      amountPaise: o.amountPaise === null ? null : Number(o.amountPaise),
      percentBps: o.percentBps,
      maxDiscountPaise: o.maxDiscountPaise === null ? null : Number(o.maxDiscountPaise),
      minSpendPaise: Number(o.minSpendPaise),
      startsAt: o.startsAt,
      endsAt: o.endsAt,
      audience: o.audience,
      minTier: o.minTier,
      campaign: o.campaign?.name ?? null,
      collections: o.collections.filter((c) => viewer.tier || !c.collection.memberOnly).map((c) => ({ slug: c.collection.slug, name: c.collection.name })),
      pieces: covered.map((p) => ({ name: p.name, href: productHref(p.slug), image: toPicture(p.images[0], "homeCard") })),
      coversAll: o.products.length + collectionIds.length === 0,
    });
  }
  return cards;
}

/** When the gift coupon stops working, for display. */
export const giftEndsAt = (expiresOn: string) => couponEndsAt(expiresOn);

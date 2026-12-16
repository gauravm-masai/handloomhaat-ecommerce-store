import "server-only";
import { getDb } from "@/lib/db";
import { AccessDenied, assertPermission, audit } from "@/modules/access/guard";
import { getLoyaltyConfig } from "@/modules/loyalty/config";
import { unavailableReason } from "@/modules/offers/rules";
import { collectionsOf } from "@/modules/offers/service";
import { applyBenefits, type CodeRejection, type OfferRule } from "@/modules/pricing/benefits";
import { audienceColumns, audienceKey, fromIstInput, offerInput, persona, toIstInput, type AudienceKey } from "./rules";

const MANAGE = "marketing.campaign.manage";
const COUPON = "marketing.coupon.create";

export type OfferRow = {
  id: string;
  name: string;
  code: string | null;
  campaignId: string | null;
  campaignName: string | null;
  type: "FIXED" | "PERCENT";
  value: number;
  productIds: string[];
  collectionIds: string[];
  audience: AudienceKey;
  minSpend: number;
  cap: number;
  startsAt: string;
  endsAt: string;
  totalLimit: number;
  perCustomerLimit: number;
  used: number;
  /** A total limit of zero: kept to show the "no uses left" message. */
  exhausted: boolean;
  version: number;
  status: "Live" | "Offline" | "Scheduled" | "Expired" | "Used up" | "Campaign inactive";
};

export async function listOfferRows(actorId: string) {
  await assertPermission(actorId, MANAGE);
  const db = getDb();
  const now = new Date();
  const [rows, products, collections, campaigns] = await Promise.all([
    db.offer.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: { products: true, collections: true, campaign: { select: { name: true, paused: true, deletedAt: true } }, _count: { select: { redemptions: true } } },
    }),
    db.product.findMany({ where: { status: "PUBLISHED" }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, code: true, categoryId: true } }),
    db.collection.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.campaign.findMany({ where: { deletedAt: null, paused: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const offers: OfferRow[] = rows.map((o) => ({
    id: o.id,
    name: o.name,
    code: o.code,
    campaignId: o.campaignId,
    campaignName: o.campaign ? `${o.campaign.name}${o.campaign.deletedAt ? " (deleted)" : ""}` : null,
    type: o.type,
    value: o.type === "FIXED" ? Number(o.amountPaise ?? 0n) / 100 : (o.percentBps ?? 0) / 100,
    productIds: o.products.map((p) => p.productId),
    collectionIds: o.collections.map((c) => c.collectionId),
    audience: audienceKey(o),
    minSpend: Number(o.minSpendPaise) / 100,
    cap: Number(o.maxDiscountPaise ?? 0n) / 100,
    startsAt: toIstInput(o.startsAt),
    endsAt: toIstInput(o.endsAt),
    totalLimit: o.totalLimit ?? 0,
    perCustomerLimit: o.perCustomerLimit ?? 0,
    used: o._count.redemptions,
    exhausted: o.totalLimit === 0,
    version: o.ruleVersion,
    status: !o.active
      ? "Offline"
      : o.campaign && (o.campaign.paused || o.campaign.deletedAt)
        ? "Campaign inactive"
        : o.startsAt > now
          ? "Scheduled"
          : o.endsAt <= now
            ? "Expired"
            : o.totalLimit !== null && o._count.redemptions >= o.totalLimit
              ? "Used up"
              : "Live",
  }));
  return { offers, products: products.map((p) => ({ ...p, published: true })), collections, campaigns };
}

export type OfferResult = { ok: true; id: string } | { ok: false; problem: "offer" | "code" | "campaign" | "changed" | "coupon" };

export async function saveOffer(actorId: string, offerId: string | null, version: number, raw: unknown): Promise<OfferResult> {
  const parsed = offerInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "offer" };
  const input = parsed.data;
  return getDb().$transaction(async (tx) => {
    await assertPermission(actorId, MANAGE, tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('marketing.offer'))`;
    const existing = offerId ? await tx.offer.findUnique({ where: { id: offerId } }) : null;
    if (offerId && (!existing || existing.ruleVersion !== version)) return { ok: false, problem: "changed" } as const;
    // Making, changing or removing a code needs the coupon permission too.
    if (input.code || existing?.code) {
      try {
        await assertPermission(actorId, COUPON, tx);
      } catch (error) {
        if (error instanceof AccessDenied) return { ok: false, problem: "coupon" } as const;
        throw error;
      }
    }
    if (input.campaignId && input.campaignId !== existing?.campaignId) {
      const campaign = await tx.campaign.findFirst({ where: { id: input.campaignId, paused: false, deletedAt: null }, select: { id: true } });
      if (!campaign) return { ok: false, problem: "campaign" } as const;
    }
    const startsAt = fromIstInput(input.startsAt);
    const endsAt = fromIstInput(input.endsAt);
    if (input.publish && input.code) {
      const clash = await tx.offer.findFirst({
        where: { code: input.code, active: true, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, ...(offerId ? { id: { not: offerId } } : {}) },
        select: { id: true },
      });
      if (clash) return { ok: false, problem: "code" } as const;
    }
    const data = {
      name: input.name,
      code: input.code || null,
      campaignId: input.campaignId,
      type: input.type,
      amountPaise: input.type === "FIXED" ? BigInt(Math.round(input.value * 100)) : null,
      percentBps: input.type === "PERCENT" ? Math.round(input.value * 100) : null,
      maxDiscountPaise: input.cap ? BigInt(input.cap) * 100n : null,
      minSpendPaise: BigInt(input.minSpend) * 100n,
      ...audienceColumns(input.audience),
      startsAt,
      endsAt,
      // Zero on screen means no limit.
      totalLimit: input.totalLimit || null,
      perCustomerLimit: input.perCustomerLimit || null,
      active: input.publish,
    };
    const products = input.productIds.map((productId) => ({ productId }));
    const collections = input.collectionIds.map((collectionId) => ({ collectionId }));
    const saved = offerId
      ? await tx.offer.update({
          where: { id: offerId },
          data: { ...data, ruleVersion: { increment: 1 }, products: { deleteMany: {}, create: products }, collections: { deleteMany: {}, create: collections } },
        })
      : await tx.offer.create({ data: { ...data, products: { create: products }, collections: { create: collections } } });
    await audit(tx, actorId, {
      action: offerId ? "offer.change" : "offer.create",
      target: `offer:${saved.id}`,
      before: existing ? { name: existing.name, code: existing.code, active: existing.active } : undefined,
      after: { name: saved.name, code: saved.code, active: saved.active },
    });
    return { ok: true, id: saved.id } as const;
  });
}

// ───────────── Test checkout ─────────────

export type TestInput = {
  persona: string;
  code: string;
  lines: { productId: string; rupees: number }[];
  points: number;
  available: number;
  fees: number;
  previousUses: number;
};

export type TestResult = {
  applied: { name: string; savingPaise: number } | null;
  pointsUsed: number;
  totalPaise: number;
  notes: string[];
  lines: { name: string; paidPaise: number }[];
};

const REASONS: Record<CodeRejection, string> = {
  INVALID: "Offline, unknown or its campaign is inactive",
  EXPIRED: "Expired",
  NOT_STARTED: "Not started yet",
  SIGN_IN: "Sign-in needed",
  MEMBERS_ONLY: "Members only",
  TIER: "Tier too low",
  EXHAUSTED: "Total uses exhausted",
  USED: "This shopper has used it",
  NO_ELIGIBLE_ITEM: "No eligible item",
  MINIMUM: "Minimum spend not met",
};

const amount = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.min(n, 10_000_000) : 0);

/** The same rules and calculation the cart uses, on a made-up bag. Nothing is saved. */
export async function testCheckout(actorId: string, input: TestInput): Promise<TestResult | { problem: "bag" | "member" }> {
  await assertPermission(actorId, MANAGE);
  const db = getDb();
  const now = new Date();
  const who = persona(String(input.persona));
  const config = await getLoyaltyConfig();
  const chosen = input.lines.filter((l) => l.productId && amount(l.rupees) > 0).slice(0, 6);
  const products = await db.product.findMany({ where: { id: { in: chosen.map((l) => String(l.productId)) } }, select: { id: true, name: true, memberOnly: true } });
  if (chosen.length === 0 || chosen.some((l) => !products.some((p) => p.id === l.productId))) return { problem: "bag" };
  if (!who.tier && products.some((p) => p.memberOnly)) return { problem: "member" };

  const code = String(input.code).replace(/\s+/g, "").toUpperCase();
  const rows = await db.offer.findMany({
    where: { active: true, OR: [{ code: null }, ...(code ? [{ code }] : [])] },
    include: { products: true, collections: true, campaign: true, _count: { select: { redemptions: true } } },
    orderBy: { id: "asc" },
  });
  const notes: string[] = [];
  const automatic: OfferRule[] = [];
  let codeInput: { offer: OfferRule } | { reason: CodeRejection } | null = code ? { reason: "INVALID" } : null;
  for (const o of rows) {
    const reason = unavailableReason(o, who, { usedTotal: o._count.redemptions, usedByCustomer: o.code ? amount(input.previousUses) : 0 }, now);
    const rule: OfferRule = {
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
    };
    if (o.code) {
      if (!reason) codeInput = { offer: rule };
      else if (codeInput && "reason" in codeInput) codeInput = { reason };
    } else if (!reason) automatic.push(rule);
    else notes.push(`${o.name}: ${REASONS[reason]}`);
  }

  const collections = await collectionsOf(db, chosen.map((l) => l.productId));
  const lines = chosen.map((l, i) => ({
    key: String(i),
    productId: l.productId,
    collectionIds: collections.get(l.productId) ?? [],
    merchandisePaise: Math.round(amount(l.rupees) * 100),
    feesPaise: i === 0 ? Math.round(amount(input.fees) * 100) : 0,
  }));
  const result = applyBenefits({
    lines,
    automatic,
    code: codeInput,
    pointsRequested: who.tier ? Math.trunc(amount(input.points)) : 0,
    pointsAvailable: who.tier ? Math.trunc(amount(input.available)) : 0,
    pointValuePaise: config.pointValuePaise,
    giftRequested: false,
    giftBalancePaise: 0,
  });
  if (result.code.state === "REJECTED") notes.push(`Code ${code}: ${REASONS[result.code.reason]}`);
  if (result.excluded) notes.push(`${result.excluded.name}: only one discount applies to an order`);
  const priced = lines.map((l, i) => {
    const b = result.lines[i];
    return { name: products.find((p) => p.id === l.productId)?.name ?? "", paidPaise: l.merchandisePaise + l.feesPaise - b.discountPaise - b.pointsPaise - b.couponPaise };
  });
  return {
    applied: result.winner ? { name: result.winner.name, savingPaise: result.winner.savingPaise } : null,
    pointsUsed: result.pointsUsed,
    totalPaise: priced.reduce((s, p) => s + p.paidPaise, 0),
    notes,
    lines: priced,
  };
}

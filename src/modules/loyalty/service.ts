import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { couponOnMerchandise } from "@/modules/pricing/benefits";
import { getLoyaltyConfig } from "./config";
import {
  addMonths,
  allocateRedemption,
  availablePoints,
  couponEndsAt,
  diwaliStartsAt,
  giftCouponExpiry,
  istYear,
  istYearRange,
  lotsOf,
  nextExpiry,
  pointsFor,
  tierProgress,
  type LedgerEntry,
  type LoyaltyConfig,
  type Lot,
  type Tier,
  type TierProgress,
} from "./rules";

type Db = Prisma.TransactionClient;

const toEntry = (e: { id: string; kind: LedgerEntry["kind"]; points: number; sourceLotId: string | null; expiresAt: Date | null; createdAt: Date }): LedgerEntry => ({
  id: e.id,
  kind: e.kind,
  points: e.points,
  sourceLotId: e.sourceLotId,
  expiresAt: e.expiresAt,
  createdAt: e.createdAt,
});

async function ledgerOf(db: Db, membershipId: string): Promise<LedgerEntry[]> {
  const rows = await db.pointsEntry.findMany({
    where: { membershipId },
    select: { id: true, kind: true, points: true, sourceLotId: true, expiresAt: true, createdAt: true },
  });
  return rows.map(toEntry);
}

/** Qualifying spend credited in the calendar year (India) that holds `now`. It restarts at zero every 1 January. */
export async function yearSpendPaise(db: Db, membershipId: string, now: Date): Promise<number> {
  const { start, end } = istYearRange(istYear(now));
  const sum = await db.pointsEntry.aggregate({ where: { membershipId, createdAt: { gte: start, lt: end } }, _sum: { qualifyingSpendPaise: true } });
  return Number(sum._sum.qualifyingSpendPaise ?? 0n);
}

// ─────────────────────────────── Joining ──────────────────────────────

/**
 * Enrols the signed-in shopper in Silver. Repeating it changes nothing: one
 * membership per shopper, so the balance and history are never duplicated.
 * Registration never enrols anyone; the shopper chooses to join.
 */
export async function joinMembership(customerId: string): Promise<{ created: boolean }> {
  const terms = await getLoyaltyConfig();
  return getDb().$transaction(async (tx) => {
    const existing = await tx.membership.findUnique({ where: { customerId }, select: { id: true } });
    if (existing) return { created: false };
    const customer = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { email: true, status: true } });
    if (customer.status !== "ACTIVE") return { created: false };
    // Two clicks at once: the second insert hits the unique customer and is ignored.
    const made = await tx.membership.createMany({ data: [{ customerId }], skipDuplicates: true });
    if (made.count === 0) return { created: false };
    await tx.mailMessage.createMany({
      data: [
        {
          eventKey: `membership-welcome:${customerId}`,
          recipient: customer.email,
          template: "membership-welcome",
          subject: "Welcome to HandloomHaat membership",
          body: `You have joined at Silver. You earn one point for every ${terms.paisePerPoint / 100} rupees of eligible spend when an order is delivered. Each point is worth ${terms.pointValuePaise / 100} rupees at checkout and lasts ${terms.expiryMonths} months.`,
        },
      ],
      skipDuplicates: true,
    });
    return { created: true };
  });
}

// ──────────────────────────────── Reading ─────────────────────────────

export type GiftCoupon = { id: string; valuePaise: number; balancePaise: number; expiresOn: string; expired: boolean };

async function giftCouponOf(db: Db, membershipId: string, now: Date): Promise<GiftCoupon | null> {
  const coupons = await db.giftCoupon.findMany({
    where: { membershipId },
    orderBy: { issueYear: "desc" },
    include: { entries: { select: { amountPaise: true } } },
    take: 2,
  });
  const views = coupons.map((c): GiftCoupon => {
    const expiresOn = c.expiresOn.toISOString().slice(0, 10);
    return {
      id: c.id,
      valuePaise: Number(c.valuePaise),
      balancePaise: Math.max(0, c.entries.reduce((sum, e) => sum + Number(e.amountPaise), 0)),
      expiresOn,
      expired: couponEndsAt(expiresOn).getTime() <= now.getTime(),
    };
  });
  // The one that can still be used wins; otherwise the latest is shown as it is.
  return views.find((c) => !c.expired && c.balancePaise > 0) ?? views[0] ?? null;
}

export type MemberState = {
  membershipId: string;
  joinedAt: Date;
  spendPaise: number;
  progress: TierProgress;
  tier: Tier;
  lots: Lot[];
  pointsAvailable: number;
  expiry: { at: Date; points: number } | null;
  gift: GiftCoupon | null;
};

/** The shopper's standing, or null when they have not joined. Points past their expiry are already out of the balance. */
export async function getMemberState(db: Db, customerId: string, now: Date, config?: LoyaltyConfig): Promise<MemberState | null> {
  const membership = await db.membership.findUnique({ where: { customerId }, select: { id: true, joinedAt: true } });
  if (!membership) return null;
  const cfg = config ?? (await getLoyaltyConfig());
  const [entries, spendPaise, gift] = await Promise.all([ledgerOf(db, membership.id), yearSpendPaise(db, membership.id, now), giftCouponOf(db, membership.id, now)]);
  const lots = lotsOf(entries, now);
  const progress = tierProgress(spendPaise, cfg);
  return { membershipId: membership.id, joinedAt: membership.joinedAt, spendPaise, progress, tier: progress.tier, lots, pointsAvailable: availablePoints(lots), expiry: nextExpiry(lots), gift };
}

export type StatementRow = {
  id: string;
  at: Date;
  kind: LedgerEntry["kind"];
  points: number;
  balance: number;
  orderNumber: number | null;
  reason: string | null;
};

/** Every movement, newest first, each with the balance after it. */
export async function getStatement(db: Db, membershipId: string, limit = 100): Promise<StatementRow[]> {
  const rows = await db.pointsEntry.findMany({
    where: { membershipId, OR: [{ points: { not: 0 } }] },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, kind: true, points: true, createdAt: true, reason: true, orderItem: { select: { order: { select: { orderNumber: true } } } } },
  });
  let balance = 0;
  const all = rows.map((r) => {
    balance += r.points;
    return { id: r.id, at: r.createdAt, kind: r.kind as LedgerEntry["kind"], points: r.points, balance, orderNumber: r.orderItem?.order.orderNumber ?? null, reason: r.reason };
  });
  return all.reverse().slice(0, limit);
}

// ─────────────────────────────── Earning ──────────────────────────────

/**
 * On delivery, for a member: one entry per line with the points it earned and
 * the amount it adds to this year's tier spend. Points come only from cash paid
 * for pieces that took no discount (extras and amounts paid by points or the
 * gift coupon earn nothing); tier spend counts everything paid. The line's
 * event key is unique, so repeating delivery cannot credit twice. Runs inside
 * the order's own transaction.
 */
export async function creditDelivery(tx: Db, orderId: string, deliveredAt: Date): Promise<void> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      customerId: true,
      items: { select: { id: true, quantity: true, cancelledQuantity: true, unitPricePaise: true, discountPaise: true, pointsPaise: true, couponPaise: true, paidPaise: true } },
    },
  });
  if (!order) return;
  const membership = await tx.membership.findUnique({ where: { customerId: order.customerId }, select: { id: true } });
  if (!membership) return;
  const config = await getLoyaltyConfig();

  for (const item of order.items) {
    if (item.cancelledQuantity >= item.quantity) continue;
    const merchandisePaise = Number(item.unitPricePaise) * item.quantity;
    const points =
      item.discountPaise > 0n
        ? 0
        : pointsFor(
            merchandisePaise - Number(item.pointsPaise) - couponOnMerchandise({ merchandisePaise, pointsPaise: Number(item.pointsPaise), couponPaise: Number(item.couponPaise) }),
            config,
          );
    const spend = Number(item.paidPaise);
    if (points === 0 && spend === 0) continue;
    await tx.pointsEntry.createMany({
      data: [
        {
          membershipId: membership.id,
          eventKey: `earn:${item.id}`,
          kind: "EARN",
          points,
          qualifyingSpendPaise: BigInt(spend),
          expiresAt: points > 0 ? addMonths(deliveredAt, config.expiryMonths) : null,
          orderItemId: item.id,
          createdAt: deliveredAt,
        },
      ],
      skipDuplicates: true,
    });
  }
  await issueGiftCouponIfDue(tx, membership.id, deliveredAt, config);
}

// ───────────────────────────── Redemption ─────────────────────────────

/**
 * Takes points for a confirmed order from the lots that expire first, split by
 * line. The caller holds the shopper's row, so two checkouts cannot both spend
 * the same points. Returns false, and writes nothing, if the balance is short.
 */
export async function spendPoints(tx: Db, membershipId: string, perLine: { orderItemId: string; points: number }[], now: Date): Promise<boolean> {
  const total = perLine.reduce((sum, l) => sum + l.points, 0);
  if (total === 0) return true;
  const lots = lotsOf(await ledgerOf(tx, membershipId), now);
  const uses = allocateRedemption(lots, total);
  if (!uses) return false;
  const queue = uses.map((u) => ({ ...u }));
  for (const line of perLine) {
    let need = line.points;
    while (need > 0) {
      const use = queue[0];
      const take = Math.min(need, use.points);
      await tx.pointsEntry.create({
        data: { membershipId, eventKey: `redeem:${line.orderItemId}:${use.lotId}`, kind: "REDEEM", points: -take, sourceLotId: use.lotId, orderItemId: line.orderItemId, createdAt: now },
      });
      use.points -= take;
      need -= take;
      if (use.points === 0) queue.shift();
    }
  }
  return true;
}

/** Takes gift coupon value for an order, once: the key names the order. */
export async function spendGiftCoupon(tx: Db, giftCouponId: string, orderId: string, amountPaise: number): Promise<void> {
  if (amountPaise <= 0) return;
  await tx.couponEntry.createMany({ data: [{ giftCouponId, eventKey: `spend:${orderId}`, amountPaise: BigInt(-amountPaise), orderId }], skipDuplicates: true });
}

// ───────────────────────────── Reversal ───────────────────────────────

/**
 * A cancelled line gives back what it used, once. Points go back to the lot they
 * came from only while that lot has not expired; expired points stay expired. Gift
 * coupon value goes back to the coupon without extending it. Nothing is reversed
 * on earnings, because a line can only be cancelled before it is delivered.
 */
export async function restoreForCancelled(tx: Db, orderId: string, itemIds: string[], now: Date): Promise<void> {
  const redeemed = await tx.pointsEntry.findMany({
    where: { kind: "REDEEM", orderItemId: { in: itemIds } },
    select: { id: true, membershipId: true, points: true, sourceLotId: true, orderItemId: true, sourceLot: { select: { expiresAt: true } } },
  });
  for (const r of redeemed) {
    if (!r.sourceLotId || !r.sourceLot?.expiresAt || r.sourceLot.expiresAt.getTime() <= now.getTime()) continue;
    await tx.pointsEntry.createMany({
      data: [{ membershipId: r.membershipId, eventKey: `restore:${r.id}`, kind: "RESTORE", points: -r.points, sourceLotId: r.sourceLotId, orderItemId: r.orderItemId, reason: "Order line cancelled", createdAt: now }],
      skipDuplicates: true,
    });
  }
  const items = await tx.orderItem.findMany({ where: { id: { in: itemIds } }, select: { id: true, couponPaise: true } });
  const spent = await tx.couponEntry.findFirst({ where: { orderId, amountPaise: { lt: 0 } }, select: { giftCouponId: true } });
  if (!spent) return;
  for (const item of items) {
    if (item.couponPaise <= 0n) continue;
    await tx.couponEntry.createMany({ data: [{ giftCouponId: spent.giftCouponId, eventKey: `restore:${item.id}`, amountPaise: item.couponPaise, orderId }], skipDuplicates: true });
  }
}

/**
 * A replacement was paid for by the piece it replaced, so its points and gift
 * coupon sit on that original line. Returns the line that was actually paid for.
 */
export async function paidLine(tx: Db, itemId: string): Promise<{ id: string; orderId: string }> {
  let line = await tx.orderItem.findUniqueOrThrow({ where: { id: itemId }, select: { id: true, orderId: true } });
  for (let hop = 0; hop < 10; hop++) {
    const link = await tx.exchangeLink.findFirst({ where: { replacementOrderId: line.orderId }, select: { originalOrderItem: { select: { id: true, orderId: true } } } });
    if (!link) break;
    line = link.originalOrderItem;
  }
  return line;
}

/**
 * For a completed refund of a delivered line: takes back the points and tier
 * spend that line earned, once. If those points are already spent the lot goes
 * negative, which is carried as a shortfall against later earnings.
 */
export async function reverseEarnings(tx: Db, orderItemId: string, refundKey: string, now: Date): Promise<void> {
  const earned = await tx.pointsEntry.findUnique({ where: { eventKey: `earn:${orderItemId}` }, select: { id: true, membershipId: true, points: true, qualifyingSpendPaise: true } });
  if (!earned) return;
  await tx.pointsEntry.createMany({
    data: [
      {
        membershipId: earned.membershipId,
        eventKey: `reverse:${refundKey}:${orderItemId}`,
        kind: "REVERSE",
        points: -earned.points,
        qualifyingSpendPaise: -earned.qualifyingSpendPaise,
        sourceLotId: earned.points > 0 ? earned.id : null,
        orderItemId,
        reason: "Refund completed",
        createdAt: now,
      },
    ],
    skipDuplicates: true,
  });
}

// ────────────────────────────── Timer work ────────────────────────────

/** Writes the expiry of lots that ran out, removing only what was unused. Dated at the expiry, once per lot. */
export async function postExpiries(db: Db, membershipId: string, now: Date): Promise<number> {
  const lots = lotsOf(await ledgerOf(db, membershipId), now).filter((l) => l.expired && l.remaining > 0);
  for (const lot of lots) {
    await db.pointsEntry.createMany({
      data: [{ membershipId, eventKey: `expire:${lot.id}`, kind: "EXPIRE", points: -lot.remaining, sourceLotId: lot.id, reason: "Points expired", createdAt: lot.expiresAt }],
      skipDuplicates: true,
    });
  }
  return lots.length;
}

/** One reminder per lot, in the Mail Outbox, for points that run out within the reminder window. */
export async function sendExpiryReminders(now: Date): Promise<number> {
  const db = getDb();
  const config = await getLoyaltyConfig();
  const horizon = new Date(now.getTime() + config.reminderDays * 86_400_000);
  const lots = await db.pointsEntry.findMany({
    where: { sourceLotId: null, points: { gt: 0 }, expiresAt: { gt: now, lte: horizon } },
    select: { id: true, points: true, expiresAt: true, membership: { select: { customer: { select: { email: true } } } }, uses: { select: { points: true } } },
  });
  let sent = 0;
  for (const lot of lots) {
    const remaining = lot.points + lot.uses.reduce((sum, u) => sum + u.points, 0);
    if (remaining <= 0 || !lot.expiresAt) continue;
    const date = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(lot.expiresAt);
    const made = await db.mailMessage.createMany({
      data: [
        {
          eventKey: `expiry-reminder:${lot.id}`,
          recipient: lot.membership.customer.email,
          template: "points-expiry",
          subject: "Your HandloomHaat points are about to expire",
          body: `${remaining} points, worth ${remaining} rupees, expire on ${date}. Use them at checkout on pieces without a discount.`,
        },
      ],
      skipDuplicates: true,
    });
    sent += made.count;
  }
  return sent + (await sendGiftReminders(now, horizon));
}

/** One reminder per gift coupon that still holds value and ends within the reminder window. */
async function sendGiftReminders(now: Date, horizon: Date): Promise<number> {
  const db = getDb();
  const coupons = await db.giftCoupon.findMany({
    where: { expiresOn: { gte: new Date(now.getTime() - 2 * 86_400_000), lte: horizon } },
    select: { id: true, expiresOn: true, entries: { select: { amountPaise: true } }, membership: { select: { customer: { select: { email: true } } } } },
  });
  let sent = 0;
  for (const coupon of coupons) {
    const expiresOn = coupon.expiresOn.toISOString().slice(0, 10);
    const balance = coupon.entries.reduce((sum, e) => sum + Number(e.amountPaise), 0);
    if (balance <= 0 || couponEndsAt(expiresOn).getTime() <= now.getTime()) continue;
    const made = await db.mailMessage.createMany({
      data: [
        {
          eventKey: `gift-reminder:${coupon.id}`,
          recipient: coupon.membership.customer.email,
          template: "gift-expiry",
          subject: "Your HandloomHaat gift coupon is about to expire",
          body: `Your gift coupon still holds ${balance / 100} rupees and is valid until ${expiresOn}.`,
        },
      ],
      skipDuplicates: true,
    });
    sent += made.count;
  }
  return sent;
}

/**
 * Issues the Diwali gift coupon, once a year, to a Platinum member: on or after
 * the Diwali date the Marketing manager set, or as soon as they qualify if that
 * is later. The (member, year) pair is unique, so repeating it adds nothing.
 */
export async function issueGiftCouponIfDue(tx: Db, membershipId: string, now: Date, config: LoyaltyConfig): Promise<boolean> {
  const year = istYear(now);
  if (Number(config.diwaliDate.slice(0, 4)) !== year || now.getTime() < diwaliStartsAt(config.diwaliDate).getTime()) return false;
  if ((await yearSpendPaise(tx, membershipId, now)) < config.platinumSpendPaise) return false;
  const made = await tx.giftCoupon.createManyAndReturn({
    data: [{ membershipId, issueYear: year, valuePaise: BigInt(config.giftCouponPaise), expiresOn: new Date(`${giftCouponExpiry(now)}T00:00:00Z`) }],
    skipDuplicates: true,
  });
  const coupon = made[0];
  if (!coupon) return false;
  const member = await tx.membership.findUniqueOrThrow({ where: { id: membershipId }, select: { customer: { select: { email: true } } } });
  await tx.couponEntry.create({ data: { giftCouponId: coupon.id, eventKey: `issue:${coupon.id}`, amountPaise: coupon.valuePaise } });
  await tx.mailMessage.createMany({
    data: [
      {
        eventKey: `gift-coupon:${coupon.id}`,
        recipient: member.customer.email,
        template: "gift-coupon",
        subject: "Your Diwali gift coupon from HandloomHaat",
        body: `As a Platinum member you have a gift coupon of ${config.giftCouponPaise / 100} rupees, valid until ${giftCouponExpiry(now)}. It can pay for pieces without a discount, and their stitching and custom colour, across several orders. It has no cash value.`,
      },
    ],
    skipDuplicates: true,
  });
  return true;
}

/** Everything the one-minute timer owes loyalty: coupons for members who qualified, expiries and reminders. */
export async function runLoyaltyWork(now: Date = new Date()): Promise<{ coupons: number; expired: number; reminders: number }> {
  const db = getDb();
  const config = await getLoyaltyConfig();
  const { start, end } = istYearRange(istYear(now));
  const qualified = await db.pointsEntry.groupBy({
    by: ["membershipId"],
    where: { createdAt: { gte: start, lt: end } },
    _sum: { qualifyingSpendPaise: true },
    having: { qualifyingSpendPaise: { _sum: { gte: BigInt(config.platinumSpendPaise) } } },
  });
  let coupons = 0;
  for (const { membershipId } of qualified) {
    if (await db.$transaction((tx) => issueGiftCouponIfDue(tx, membershipId, now, config))) coupons++;
  }
  let expired = 0;
  const withLots = await db.pointsEntry.findMany({ where: { sourceLotId: null, points: { gt: 0 }, expiresAt: { lte: now } }, select: { membershipId: true }, distinct: ["membershipId"] });
  for (const { membershipId } of withLots) expired += await postExpiries(db, membershipId, now);
  return { coupons, expired, reminders: await sendExpiryReminders(now) };
}

// ───────────────────────────── The Membership page ────────────────────

export type MembershipPage = {
  config: LoyaltyConfig;
  /** Null for a shopper who has not joined (and for guests, who never reach this). */
  member: (MemberState & { statement: StatementRow[] }) | null;
};

/**
 * Everything the Membership page shows a signed-in shopper. Points that have run
 * out are written to the statement first, so the statement and the balance agree.
 */
export async function getMembershipPage(customerId: string, now: Date = new Date()): Promise<MembershipPage> {
  const db = getDb();
  const config = await getLoyaltyConfig();
  const membership = await db.membership.findUnique({ where: { customerId }, select: { id: true } });
  if (!membership) return { config, member: null };
  await postExpiries(db, membership.id, now);
  const [state, statement] = await Promise.all([getMemberState(db, customerId, now, config), getStatement(db, membership.id)]);
  return { config, member: state ? { ...state, statement } : null };
}

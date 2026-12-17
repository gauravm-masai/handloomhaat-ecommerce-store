import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission } from "@/modules/access/guard";
import { getLoyaltyConfig } from "@/modules/loyalty/config";
import { istYear, istYearRange, tierForSpend, TIERS } from "@/modules/loyalty/rules";
import { clickThrough } from "@/modules/funnel/campaign-rules";
import { istDate, istDayStart } from "./rules";

const ACTIVITY = [
  ["EARN", "Earned"],
  ["REDEEM", "Redeemed"],
  ["EXPIRE", "Expired"],
  ["ADJUST", "Adjusted"],
  ["RESTORE", "Restored"],
  ["REVERSE", "Reversed"],
] as const;

const validDay = (value: string | undefined): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(istDayStart(value).getTime());

type ReportQuery = { from?: string; to?: string; campaign?: string };

/** The Marketing workspace's report. Without dates it covers this month so far. */
export async function getReport(actorId: string, raw: ReportQuery, now = new Date()) {
  await assertPermission(actorId, "marketing.analytics.view");
  return programmeReport(raw, now);
}

/**
 * Campaign and programme totals, shared with the Business Owner's report so both
 * read the same figures for the same dates. Actual orders and ledger entries, plus
 * the anonymous views and clicks counted on the homepage banners and featured
 * collections of campaigns. The caller checks the permission first.
 */
export async function programmeReport(raw: ReportQuery, now = new Date()) {
  const db = getDb();
  const today = istDate(now);
  const from = validDay(raw.from) ? raw.from : `${today.slice(0, 8)}01`;
  const to = validDay(raw.to) ? raw.to : today;
  const invalid = from > to;
  const start = invalid ? now : istDayStart(from);
  const end = invalid ? now : new Date(istDayStart(to).getTime() + 86_400_000);
  const campaigns = await db.campaign.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, deletedAt: true } });
  const campaign = campaigns.find((c) => c.id === raw.campaign)?.id ?? "";

  const redemptions = await db.offerRedemption.findMany({
    where: { createdAt: { gte: start, lt: end }, offer: { campaignId: campaign || { not: null } } },
    select: { discountPaise: true, offer: { select: { campaignId: true } }, order: { select: { id: true, orderNumber: true, confirmedAt: true, items: { select: { pointsEntries: { select: { kind: true, points: true } } } } } } },
  });
  // One row per order, however many lines or offers it has.
  const orders = new Map<string, { number: number; at: string; discountPaise: number; earned: number; redeemed: number }>();
  for (const r of redemptions) {
    const points = r.order.items.flatMap((i) => i.pointsEntries);
    const sum = (kind: string) => points.filter((p) => p.kind === kind).reduce((s, p) => s + p.points, 0);
    const row = orders.get(r.order.id) ?? { number: r.order.orderNumber, at: istDate(r.order.confirmedAt), discountPaise: 0, earned: sum("EARN"), redeemed: 0 - sum("REDEEM") };
    row.discountPaise += Number(r.discountPaise);
    orders.set(r.order.id, row);
  }

  // Per campaign, an order counts once however many lines or offers it has.
  const perCampaign = new Map<string, { orders: Set<string>; discountPaise: number }>();
  for (const r of redemptions) {
    const row = perCampaign.get(r.offer.campaignId!) ?? { orders: new Set<string>(), discountPaise: 0 };
    row.orders.add(r.order.id);
    row.discountPaise += Number(r.discountPaise);
    perCampaign.set(r.offer.campaignId!, row);
  }

  // Views and clicks, counted once for each visitor and minute, in the same dates.
  const reach = await db.campaignEvent.groupBy({ by: ["campaignId", "kind"], where: { occurredAt: { gte: start, lt: end }, ...(campaign ? { campaignId: campaign } : {}) }, _count: { _all: true } });
  const seen = (id: string, kind: "VIEW" | "CLICK") => reach.find((e) => e.campaignId === id && e.kind === kind)?._count._all ?? 0;

  // Tiers as they stood at the close: that year's spend, so far, of those who had joined.
  const close = new Date(Math.min(end.getTime(), now.getTime()));
  const year = istYearRange(istYear(new Date(close.getTime() - 1)));
  const [enrolments, memberships, spends, opening, activity, config] = await Promise.all([
    db.membership.count({ where: { joinedAt: { gte: start, lt: end } } }),
    db.membership.findMany({ where: { joinedAt: { lt: close } }, select: { id: true } }),
    db.pointsEntry.groupBy({ by: ["membershipId"], where: { createdAt: { gte: year.start, lt: close < year.end ? close : year.end } }, _sum: { qualifyingSpendPaise: true } }),
    db.pointsEntry.aggregate({ where: { createdAt: { lt: start } }, _sum: { points: true } }),
    db.pointsEntry.groupBy({ by: ["kind"], where: { createdAt: { gte: start, lt: end } }, _sum: { points: true } }),
    getLoyaltyConfig(),
  ]);
  const spend = new Map(spends.map((s) => [s.membershipId, Number(s._sum.qualifyingSpendPaise ?? 0n)]));
  const byKind = new Map(activity.map((a) => [a.kind, a._sum.points ?? 0]));
  const openingPoints = opening._sum.points ?? 0;
  const list = [...orders.values()].sort((a, b) => b.number - a.number);
  return {
    from,
    to,
    campaign,
    invalid,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.deletedAt ? `${c.name} (deleted)` : c.name })),
    orders: list,
    byCampaign: campaigns
      .filter((c) => !campaign || c.id === campaign)
      .map((c) => ({ id: c.id, name: c.deletedAt ? `${c.name} (deleted)` : c.name, orders: perCampaign.get(c.id)?.orders.size ?? 0,
        discountPaise: perCampaign.get(c.id)?.discountPaise ?? 0,
        views: seen(c.id, "VIEW"),
        clicks: seen(c.id, "CLICK"),
        clickThroughPct: clickThrough(seen(c.id, "VIEW"), seen(c.id, "CLICK")),
      })),
    views: reach.filter((e) => e.kind === "VIEW").reduce((n, e) => n + e._count._all, 0),
    clicks: reach.filter((e) => e.kind === "CLICK").reduce((n, e) => n + e._count._all, 0),
    discountPaise: list.reduce((s, o) => s + o.discountPaise, 0),
    earned: list.reduce((s, o) => s + o.earned, 0),
    enrolments,
    tiers: TIERS.map((tier) => ({ tier, count: memberships.filter((m) => tierForSpend(spend.get(m.id) ?? 0, config) === tier).length })),
    openingPoints,
    activity: ACTIVITY.map(([kind, label]) => ({ label, points: byKind.get(kind) ?? 0 })),
    closingPoints: openingPoints + [...byKind.values()].reduce((s, n) => s + n, 0),
  };
}

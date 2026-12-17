import "server-only";
import { assertPermission } from "@/modules/access/guard";
import { programmeReport } from "@/modules/marketing/reports";
import { istDate } from "@/modules/marketing/rules";
import { type PeriodQuery, resolvePeriod } from "./period";

/**
 * Campaign and loyalty results, from the same calculation as the Marketing
 * workspace. Order rows are not passed on: the owner sees totals only.
 */
export async function getMarketingReport(actorId: string, query: PeriodQuery & { campaign?: string }, now: Date = new Date()) {
  await assertPermission(actorId, "report.report.view");
  const period = resolvePeriod(query, istDate(now));
  const report = await programmeReport({ from: period.from, to: period.to, campaign: query.campaign }, now);
  return {
    period,
    refreshedAt: now,
    campaign: report.campaign,
    campaigns: report.campaigns,
    byCampaign: report.byCampaign,
    views: report.views,
    clicks: report.clicks,
    // Over all the shown campaigns, so an order with two of them counts once.
    orders: report.orders.length,
    discountPaise: report.discountPaise,
    enrolments: report.enrolments,
    tiers: report.tiers,
    openingPoints: report.openingPoints,
    activity: report.activity,
    closingPoints: report.closingPoints,
  };
}
export type MarketingReport = Awaited<ReturnType<typeof getMarketingReport>>;

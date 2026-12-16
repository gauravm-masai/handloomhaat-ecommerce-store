import { OverviewView } from "@/components/staff/analytics/OverviewView";
import { isMetric } from "@/modules/analytics/metrics";
import type { PeriodQuery } from "@/modules/analytics/period";
import { getOverview } from "@/modules/analytics/service";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<PeriodQuery & { trend?: string }>;

export default async function AnalyticsPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.dashboard.view")) return <p className="type-body">Your role does not include the dashboard.</p>;
  const { trend = "", ...query } = await searchParams;
  const report = await getOverview(actor.id, query);
  return <OverviewView report={report} trend={isMetric(trend) ? trend : "booked"} today={istDate(new Date())} canDrill={actor.permissions.has("report.metric.view")} />;
}

import { MarketingView } from "@/components/staff/analytics/MarketingView";
import { getMarketingReport } from "@/modules/analytics/marketing";
import type { PeriodQuery } from "@/modules/analytics/period";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function MarketingAnalyticsPage({ searchParams }: { searchParams: Promise<PeriodQuery & { campaign?: string }> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.report.view")) return <p className="type-body">Your role does not include this report.</p>;
  return <MarketingView report={await getMarketingReport(actor.id, await searchParams)} today={istDate(new Date())} />;
}

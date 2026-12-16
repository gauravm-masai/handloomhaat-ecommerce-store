import { FinanceView } from "@/components/staff/analytics/FinanceView";
import { getFinanceReport } from "@/modules/analytics/finance";
import type { PeriodQuery } from "@/modules/analytics/period";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function FinanceReportPage({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.report.view")) return <p className="type-body">Your role does not include this report.</p>;
  return <FinanceView report={await getFinanceReport(actor.id, await searchParams)} today={istDate(new Date())} />;
}

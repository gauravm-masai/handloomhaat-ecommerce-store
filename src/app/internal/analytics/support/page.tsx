import { SupportView } from "@/components/staff/analytics/SupportView";
import type { PeriodQuery } from "@/modules/analytics/period";
import { getSupportReport } from "@/modules/analytics/support";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function SupportReportPage({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.report.view")) return <p className="type-body">Your role does not include this report.</p>;
  return <SupportView report={await getSupportReport(actor.id, await searchParams)} today={istDate(new Date())} />;
}

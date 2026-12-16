import { SalesView } from "@/components/staff/analytics/SalesView";
import type { PeriodQuery } from "@/modules/analytics/period";
import { getSales } from "@/modules/analytics/sales";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function SalesPage({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.report.view")) return <p className="type-body">Your role does not include this report.</p>;
  const report = await getSales(actor.id, await searchParams);
  return <SalesView report={report} today={istDate(new Date())} canDrill={actor.permissions.has("report.metric.view")} />;
}

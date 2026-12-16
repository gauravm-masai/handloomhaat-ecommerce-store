import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { ReportView } from "@/components/staff/marketing/ReportView";
import { getReport } from "@/modules/marketing/reports";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<{ from?: string; to?: string; campaign?: string }>;

export default async function ReportsPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("marketing.analytics.view")) return <NotAllowed />;
  return <ReportView report={await getReport(actor.id, await searchParams)} />;
}

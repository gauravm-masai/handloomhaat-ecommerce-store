import { CustomersView } from "@/components/staff/analytics/CustomersView";
import { getCustomerReport } from "@/modules/analytics/customers";
import type { PeriodQuery } from "@/modules/analytics/period";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.report.view")) return <p className="type-body">Your role does not include this report.</p>;
  return <CustomersView report={await getCustomerReport(actor.id, await searchParams)} today={istDate(new Date())} />;
}

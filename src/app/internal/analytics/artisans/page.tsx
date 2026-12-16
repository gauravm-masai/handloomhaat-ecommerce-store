import { ArtisansView } from "@/components/staff/analytics/ArtisansView";
import { getProduction } from "@/modules/analytics/artisans";
import type { PeriodQuery } from "@/modules/analytics/period";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function ArtisanProductionPage({ searchParams }: { searchParams: Promise<PeriodQuery> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.report.view")) return <p className="type-body">Your role does not include this report.</p>;
  return <ArtisansView report={await getProduction(actor.id, await searchParams)} today={istDate(new Date())} />;
}

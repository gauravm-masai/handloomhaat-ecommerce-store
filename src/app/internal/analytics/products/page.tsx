import { ProductsView } from "@/components/staff/analytics/ProductsView";
import type { PeriodQuery } from "@/modules/analytics/period";
import { getProducts } from "@/modules/analytics/products";
import type { ProductQuery } from "@/modules/analytics/products-rules";
import { istDate } from "@/modules/marketing/rules";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<PeriodQuery & ProductQuery> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("report.report.view")) return <p className="type-body">Your role does not include this report.</p>;
  return <ProductsView report={await getProducts(actor.id, await searchParams)} today={istDate(new Date())} />;
}

import { InvoiceList } from "@/components/staff/finance/InvoiceList";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listInvoices } from "@/modules/finance/records";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<{ q?: string; page?: string }>;

export default async function InvoicesPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("invoice.view")) return <NotAllowed />;
  const { q, ...query } = await searchParams;
  return <InvoiceList {...await listInvoices(actor.id, { ...query, search: q ?? "" })} />;
}

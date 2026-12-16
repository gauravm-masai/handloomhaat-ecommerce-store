import { PaymentList } from "@/components/staff/finance/PaymentList";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listPaymentAttempts } from "@/modules/finance/records";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<{ q?: string; state?: string; method?: string; page?: string }>;

export default async function PaymentAttemptsPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("payment.record.view")) return <NotAllowed />;
  const { q, ...query } = await searchParams;
  return <PaymentList {...await listPaymentAttempts(actor.id, { ...query, search: q ?? "" })} canViewInvoice={actor.permissions.has("invoice.view")} />;
}

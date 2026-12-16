import { PaymentQuestions } from "@/components/staff/finance/PaymentQuestions";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listPaymentEnquiries } from "@/modules/finance/enquiries";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<{ q?: string; state?: string; page?: string }>;

export default async function PaymentEnquiriesPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("payment.dispute.advise")) return <NotAllowed />;
  const { q, ...query } = await searchParams;
  const list = await listPaymentEnquiries(actor.id, { ...query, search: q ?? "" });
  return <PaymentQuestions {...list} canViewInvoice={actor.permissions.has("invoice.view")} />;
}

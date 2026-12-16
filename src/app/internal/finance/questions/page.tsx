import { PaymentQuestions } from "@/components/staff/finance/PaymentQuestions";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { requireStaff } from "@/modules/staff-auth/session";
import { listPaymentQuestions } from "@/modules/support/finance";

export default async function PaymentQuestionsPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("payment.dispute.advise")) return <NotAllowed />;
  return <PaymentQuestions {...await listPaymentQuestions(actor.id)} />;
}

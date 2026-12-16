import { RefundQuestions } from "@/components/staff/finance/RefundQuestions";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { RefundList } from "@/components/staff/support/RefundList";
import { listRefundQuestions } from "@/modules/finance/decide";
import { requireStaff } from "@/modules/staff-auth/session";
import { listStaffRefunds } from "@/modules/support/orders";

type Query = Promise<{ status?: string; page?: string }>;

export default async function SupportRefundsPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("order.all.view")) return <NotAllowed />;
  const questions = actor.permissions.has("support.escalation.handle") ? await listRefundQuestions(actor.id) : [];
  return (
    <>
      <RefundList {...await listStaffRefunds(actor.id, await searchParams)} />
      <RefundQuestions questions={questions} />
    </>
  );
}

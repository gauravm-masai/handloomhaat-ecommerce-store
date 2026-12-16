import { RefundQueue } from "@/components/staff/finance/RefundQueue";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listRefundQueue } from "@/modules/finance/refunds";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<{ q?: string; status?: string; page?: string }>;

export default async function RefundQueuePage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("refund.process")) return <NotAllowed />;
  const { q, ...query } = await searchParams;
  return <RefundQueue {...await listRefundQueue(actor.id, { ...query, search: q ?? "" })} />;
}

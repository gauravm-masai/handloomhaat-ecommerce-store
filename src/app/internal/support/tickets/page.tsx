import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { TicketQueue } from "@/components/staff/support/TicketQueue";
import { requireStaff } from "@/modules/staff-auth/session";
import { listQueue } from "@/modules/support/staff";

type Query = Promise<{ q?: string; priority?: string; status?: string; owner?: string; page?: string }>;

export default async function SupportQueuePage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("support.escalation.handle")) return <NotAllowed />;
  const { q, ...query } = await searchParams;
  return <TicketQueue {...await listQueue(actor.id, { ...query, search: q ?? "" })} />;
}

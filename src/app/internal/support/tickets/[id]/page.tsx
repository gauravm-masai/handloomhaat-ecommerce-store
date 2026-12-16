import { notFound } from "next/navigation";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { TicketCase } from "@/components/staff/support/TicketCase";
import { requireStaff } from "@/modules/staff-auth/session";
import { ticketFinance } from "@/modules/support/finance";
import { openCommitments } from "@/modules/support/resolve";
import { getStaffTicket } from "@/modules/support/staff";

export default async function SupportTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("support.escalation.handle")) return <NotAllowed />;
  const ticket = await getStaffTicket(actor.id, (await params).id);
  if (!ticket) notFound();
  return <TicketCase ticket={ticket} finance={await ticketFinance(actor.id, ticket.id)} canRequestRefund={actor.permissions.has("refund.request")} blockers={await openCommitments(actor.id, ticket.id)} />;
}

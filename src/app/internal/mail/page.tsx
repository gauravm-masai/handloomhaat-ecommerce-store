import { MailList } from "@/components/staff/mail/MailList";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listMail } from "@/modules/mail/outbox";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<{ q?: string; page?: string }>;

export default async function MailOutboxPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("mail.read")) return <NotAllowed />;
  const { q, ...query } = await searchParams;
  return <MailList {...await listMail(actor.id, { ...query, search: q ?? "" })} />;
}

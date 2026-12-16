import { MemberDirectory } from "@/components/staff/marketing/MemberDirectory";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listGiftCoupons, listMembers, memberAccess } from "@/modules/marketing/members";
import { requireStaff } from "@/modules/staff-auth/session";

type Query = Promise<{ q?: string; tier?: string; page?: string }>;

export default async function MembersPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("marketing.loyalty.manage")) return <NotAllowed />;
  const query = await searchParams;
  const filter = { search: String(query.q ?? "").slice(0, 80), tier: String(query.tier ?? ""), page: Number(query.page ?? 1) };
  const [members, gifts, access] = await Promise.all([listMembers(actor.id, filter), listGiftCoupons(actor.id), memberAccess(actor.id)]);
  return <MemberDirectory {...members} filter={filter} gifts={gifts} access={access} />;
}

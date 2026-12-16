import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { ReturnList } from "@/components/staff/support/ReturnList";
import { requireStaff } from "@/modules/staff-auth/session";
import { listStaffReturns } from "@/modules/support/orders";

type Query = Promise<{ view?: string; page?: string }>;

export default async function SupportReturnsPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("order.all.view")) return <NotAllowed />;
  return <ReturnList {...await listStaffReturns(actor.id, await searchParams)} />;
}

import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { OrderList } from "@/components/staff/support/OrderList";
import { requireStaff } from "@/modules/staff-auth/session";
import { listStaffOrders } from "@/modules/support/orders";

type Query = Promise<{ q?: string; status?: string; page?: string }>;

export default async function SupportOrdersPage({ searchParams }: { searchParams: Query }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("order.all.view")) return <NotAllowed />;
  const { q, ...query } = await searchParams;
  return <OrderList {...await listStaffOrders(actor.id, { ...query, search: q ?? "" })} />;
}

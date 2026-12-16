import { notFound } from "next/navigation";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { OrderCase } from "@/components/staff/support/OrderCase";
import { requireStaff } from "@/modules/staff-auth/session";
import { getStaffOrder } from "@/modules/support/orders";

export default async function SupportOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("order.all.view")) return <NotAllowed />;
  const order = await getStaffOrder(actor.id, (await params).id);
  if (!order) notFound();
  return <OrderCase order={order} canDecide={actor.permissions.has("fulfilment.exception.resolve")} />;
}

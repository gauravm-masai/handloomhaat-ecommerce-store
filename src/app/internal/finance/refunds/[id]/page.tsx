import { notFound } from "next/navigation";
import { RefundCase } from "@/components/staff/finance/RefundCase";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { getRefundCase } from "@/modules/finance/refunds";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function RefundCasePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("refund.process")) return <NotAllowed />;
  const refund = await getRefundCase(actor.id, (await params).id);
  if (!refund) notFound();
  return <RefundCase refund={refund} canViewInvoice={actor.permissions.has("invoice.view")} />;
}

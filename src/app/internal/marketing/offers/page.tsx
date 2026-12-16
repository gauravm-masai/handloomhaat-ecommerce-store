import { OfferDirectory } from "@/components/staff/marketing/OfferDirectory";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listOfferRows } from "@/modules/marketing/offers";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function OffersPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("marketing.campaign.manage")) return <NotAllowed />;
  return <OfferDirectory {...await listOfferRows(actor.id)} canCode={actor.permissions.has("marketing.coupon.create")} />;
}

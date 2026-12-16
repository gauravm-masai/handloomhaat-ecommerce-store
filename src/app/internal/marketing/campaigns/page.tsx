import { CampaignDirectory } from "@/components/staff/marketing/CampaignDirectory";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listCampaigns } from "@/modules/marketing/campaigns";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function CampaignsPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("marketing.campaign.manage")) return <NotAllowed />;
  return <CampaignDirectory {...await listCampaigns(actor.id)} />;
}

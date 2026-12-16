import { ContentDirectory } from "@/components/staff/marketing/ContentDirectory";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { listContent } from "@/modules/marketing/content";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function ContentPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("marketing.content.manage")) return <NotAllowed />;
  return <ContentDirectory {...await listContent(actor.id)} />;
}

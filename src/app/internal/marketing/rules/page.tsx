import { RulesForm } from "@/components/staff/marketing/RulesForm";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { getRules } from "@/modules/marketing/program";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function RulesPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("marketing.loyalty.manage")) return <NotAllowed />;
  return <RulesForm rules={await getRules(actor.id)} />;
}

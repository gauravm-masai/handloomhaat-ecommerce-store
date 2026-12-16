import { FinanceSettings } from "@/components/staff/finance/FinanceSettings";
import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { getFinanceSettings } from "@/modules/finance/settings";
import { getPolicy } from "@/modules/pricing/policy";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function FinanceSettingsPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("settings.financial.change")) return <NotAllowed />;
  const [values, policy] = await Promise.all([getFinanceSettings(actor.id), getPolicy()]);
  return <FinanceSettings values={values} policy={policy} />;
}

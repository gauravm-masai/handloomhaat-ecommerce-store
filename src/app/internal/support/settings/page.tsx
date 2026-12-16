import { NotAllowed } from "@/components/staff/marketing/NotAllowed";
import { SettingsForm } from "@/components/staff/support/SettingsForm";
import { requireStaff } from "@/modules/staff-auth/session";
import { getOperationalSettings } from "@/modules/support/settings";

export default async function SupportSettingsPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("settings.operational.change")) return <NotAllowed />;
  const values = await getOperationalSettings(actor.id);
  return <SettingsForm values={values} />;
}

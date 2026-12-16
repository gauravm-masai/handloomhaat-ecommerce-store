import { RoleDirectory } from "@/components/staff/RoleDirectory";
import { listRoles } from "@/modules/access/roles";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function RolesPage() {
  const actor = await requireStaff();
  if (!actor.permissions.has("access.permission.view")) return null;
  return <RoleDirectory roles={await listRoles(actor.id)} />;
}

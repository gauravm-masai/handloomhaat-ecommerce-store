import { StaffDirectory } from "@/components/staff/StaffDirectory";
import { listRoles } from "@/modules/access/roles";
import { getStaffRecord, listStaff, PAGE_SIZE } from "@/modules/access/staff";
import { requireStaff } from "@/modules/staff-auth/session";

type Params = Record<string, string | string[] | undefined>;

export default async function StaffAccountsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const actor = await requireStaff();
  // The layout shows "access denied"; nothing is read here for anyone else.
  if (!actor.permissions.has("access.staff.manage")) return null;
  const params = await searchParams;
  const [directory, roles, selected] = await Promise.all([
    listStaff(actor.id, params),
    listRoles(actor.id),
    typeof params.staff === "string" ? getStaffRecord(actor.id, params.staff) : null,
  ]);
  return <StaffDirectory directory={directory} roles={roles} selected={selected} pageSize={PAGE_SIZE} />;
}

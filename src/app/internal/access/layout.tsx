import Link from "next/link";
import { Gate } from "@/components/staff/Gate";
import { Shell } from "@/components/staff/Shell";
import { textButton } from "@/components/staff/ui";
import { Button } from "@/components/ui/Button";
import { PERMISSIONS, ROLE_CODES } from "@/modules/access/permissions";
import { staffSignOutAction } from "@/modules/staff-auth/actions";
import { requireStaff } from "@/modules/staff-auth/session";

/** Only the Access Administrator gets the workspace. Pages and actions check again themselves. */
export default async function AccessLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const staff = await requireStaff();
  if (!staff.permissions.has("access.staff.manage")) {
    return (
      <Gate title="Access denied" intro="Your role does not allow this page. No changes were made.">
        <Link href="/internal/set-password" className={textButton}>
          Change my password
        </Link>
        <form action={staffSignOutAction}>
          <Button type="submit" variant="secondary">
            Sign out
          </Button>
        </form>
      </Gate>
    );
  }
  const role = staff.roles.find((r) => r.code === ROLE_CODES.accessAdmin)?.name ?? staff.roles[0]?.name ?? "";
  return (
    <Shell user={{ id: staff.id, name: staff.name, role }} permissions={[...staff.permissions].map((p) => PERMISSIONS.get(p)?.label ?? p)}>
      {children}
    </Shell>
  );
}

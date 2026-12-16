import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { PERMISSIONS, ROLE_CODES } from "@/modules/access/permissions";
import { staffSignOutAction } from "@/modules/staff-auth/actions";
import { opens, PASSWORD_PATH, workspacesFor } from "@/modules/staff-auth/landing";
import { requireStaff } from "@/modules/staff-auth/session";
import { Gate } from "./Gate";
import { Shell } from "./Shell";
import { textButton } from "./ui";

/** The staff frame around one workspace, or "Access denied" for a role that does not open it. */
export async function WorkspaceGate({ permission, note, children }: { permission: string | string[]; note?: string; children: ReactNode }) {
  const staff = await requireStaff();
  if (!opens(staff.permissions, permission)) {
    return (
      <Gate title="Access denied" intro="Your role does not allow this page. No changes were made.">
        <Link href={PASSWORD_PATH} className={textButton}>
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
  const role = staff.roles.find((r) => r.code === ROLE_CODES.accessAdmin)?.name ?? staff.roles.map((r) => r.name).join(", ");
  return (
    <Shell
      user={{ id: staff.id, name: staff.name, role }}
      permissions={[...staff.permissions].map((p) => PERMISSIONS.get(p)?.label ?? p)}
      workspaces={workspacesFor(staff.permissions)}
      note={note}
    >
      {children}
    </Shell>
  );
}

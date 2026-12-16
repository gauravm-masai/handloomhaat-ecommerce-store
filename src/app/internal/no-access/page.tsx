import Link from "next/link";
import { redirect } from "next/navigation";
import { Gate } from "@/components/staff/Gate";
import { textButton } from "@/components/staff/ui";
import { Button } from "@/components/ui/Button";
import { staffSignOutAction } from "@/modules/staff-auth/actions";
import { landingPath, NO_ACCESS_PATH, PASSWORD_PATH } from "@/modules/staff-auth/landing";
import { requireStaff } from "@/modules/staff-auth/session";

/** A signed-in staff member with no workspace to open yet. */
export default async function NoAccessPage() {
  const staff = await requireStaff();
  const home = landingPath(staff.permissions);
  if (home !== NO_ACCESS_PATH) redirect(home);
  return (
    <Gate title="No workspace available" intro="Your roles do not open a workspace yet. Ask your Access Administrator if you expected one.">
      <p className="type-label">Signed in as {staff.email}.</p>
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

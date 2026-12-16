import Link from "next/link";
import { ChangePasswordForm, SetPasswordForm } from "@/components/staff/AuthForms";
import { Gate } from "@/components/staff/Gate";
import { Alert, Note, textButton } from "@/components/staff/ui";
import { ROLE_CODES } from "@/modules/access/permissions";
import { linkState } from "@/modules/staff-auth/service";
import { requireStaff } from "@/modules/staff-auth/session";

/** With a token: the emailed link. Without one: a signed-in staff member changing their own password. */
export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;

  if (token === undefined) {
    const staff = await requireStaff();
    return (
      <Gate title="Change password" intro={`Signed in as ${staff.email}.`}>
        {staff.roles.some((r) => r.code === ROLE_CODES.accessAdmin) ? (
          <Note>The Access Administrator password is managed by the backend database engineer.</Note>
        ) : (
          <ChangePasswordForm />
        )}
        <Link href="/internal" className={textButton}>
          Back
        </Link>
      </Gate>
    );
  }

  const state = await linkState(token);
  return (
    <Gate title="Set your password" intro="Choose a password for your staff account.">
      {state === "valid" ? (
        <SetPasswordForm token={token} />
      ) : (
        <>
          <Alert>
            {state === "expired" ? "This link has expired." : "This link is not valid. It may already have been used, or a newer one was sent."} Ask your Access Administrator for a new one.
          </Alert>
          <Link href="/internal" className={textButton}>
            Go to staff sign-in
          </Link>
        </>
      )}
    </Gate>
  );
}

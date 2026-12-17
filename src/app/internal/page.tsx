import { redirect } from "next/navigation";
import { StaffSignInForm } from "@/components/staff/AuthForms";
import { Gate } from "@/components/staff/Gate";
import { landingPath } from "@/modules/staff-auth/landing";
import { getStaff } from "@/modules/staff-auth/session";

/** A contact is shown only when both its name and email are set in the environment. */
function readContact(prefix: "ACCESS_ADMIN" | "DB_ADMIN") {
  const name = process.env[`${prefix}_CONTACT_NAME`]?.trim();
  const email = process.env[`${prefix}_CONTACT_EMAIL`]?.trim();
  return name && email ? { name, email } : null;
}

function Contact({ person }: { person: { name: string; email: string } | null }) {
  if (!person) return null;
  return (
    <>
      {" "}
      ({person.name},{" "}
      <a className="font-semibold text-action underline" href={`mailto:${person.email}`}>
        {person.email}
      </a>
      )
    </>
  );
}

export default async function InternalSignInPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  const accessAdmin = readContact("ACCESS_ADMIN");
  const dbAdmin = readContact("DB_ADMIN");
  const staff = await getStaff();
  if (staff) redirect(landingPath(staff.permissions));
  return (
    <Gate title="Staff sign-in" intro="Use your HandloomHaat staff account.">
      <StaffSignInForm expired={expired === "1"} />
      <details className="type-label">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-action">Need help signing in?</summary>
        <p className="mt-2">
          Ask your Access Administrator
          <Contact person={accessAdmin} /> for a single-use password link. It expires after 30 minutes.
        </p>
        <p className="mt-2">
          Access Administrators should contact the backend database admin
          <Contact person={dbAdmin} />.
        </p>
      </details>
    </Gate>
  );
}

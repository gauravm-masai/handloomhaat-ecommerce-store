import { redirect } from "next/navigation";
import { StaffSignInForm } from "@/components/staff/AuthForms";
import { Gate } from "@/components/staff/Gate";
import { landingPath } from "@/modules/staff-auth/landing";
import { getStaff } from "@/modules/staff-auth/session";

export default async function InternalSignInPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  const staff = await getStaff();
  if (staff) redirect(landingPath(staff.permissions));
  return (
    <Gate title="Staff sign-in" intro="Use your HandloomHaat staff account.">
      <StaffSignInForm expired={expired === "1"} />
      <details className="type-label">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-action">Need help signing in?</summary>
        <p className="mt-2">Ask your Access Administrator for a single-use password link. It expires after 30 minutes.</p>
        <p className="mt-2">Access Administrators should contact the backend database engineer.</p>
      </details>
    </Gate>
  );
}

import { redirect } from "next/navigation";
import { landingPath } from "@/modules/staff-auth/landing";
import { requireStaff } from "@/modules/staff-auth/session";

/** Any internal address with no page: sign-in for a visitor, their own home page for staff. */
export default async function UnknownInternalPage() {
  redirect(landingPath((await requireStaff()).permissions));
}

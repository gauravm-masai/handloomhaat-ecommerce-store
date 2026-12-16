import { redirect } from "next/navigation";
import { NO_ACCESS_PATH, workspacesFor } from "@/modules/staff-auth/landing";
import { requireStaff } from "@/modules/staff-auth/session";

/** The workspace's own address opens the first finance tab this person may see. */
export default async function FinancePage() {
  const actor = await requireStaff();
  const finance = workspacesFor(actor.permissions).find((w) => w.title === "Finance");
  redirect(finance?.tabs[0]?.href ?? NO_ACCESS_PATH);
}

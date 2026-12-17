import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import { getShopperId } from "@/lib/session";

// The My Account shell: heading, side menu and sign out around every account page.
// Private: read on every request, never shared between shoppers.
export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account");
  return <AccountShell>{children}</AccountShell>;
}

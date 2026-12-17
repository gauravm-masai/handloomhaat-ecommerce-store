import type { ReactNode } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import { getShopperId } from "@/lib/session";

// The My Account shell: heading, side menu and sign out around every account page.
// Private: read on every request, never shared between shoppers.
export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const customerId = await getShopperId();
  // A guest is sent to sign in by the page itself, which knows its own address, so they return
  // to the page they asked for (My Orders, Wishlist, Returns) and not to the overview.
  if (!customerId) return <>{children}</>;
  return <AccountShell>{children}</AccountShell>;
}

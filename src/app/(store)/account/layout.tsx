import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AccountNav } from "@/components/account/AccountNav";
import { SignOutButton } from "@/components/account/AccountForms";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";

// The My Account shell: heading, side menu and sign out around every account page.
// Private: read on every request, never shared between shoppers.
export const dynamic = "force-dynamic";

const MENU = [
  ["overview", "/account"],
  ["orders", "/account/orders"],
  ["returns", "/account/returns"],
  ["wishlist", "/account/wishlist"],
  ["membership", "/membership"],
  ["profile", "/account/profile"],
  ["addresses", "/account/addresses"],
  ["measurements", "/account/measurements"],
  ["preferences", "/account/preferences"],
  ["security", "/account/security"],
  ["help", "/help"],
] as const;

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account");
  const s = await getStrings();
  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("auth.account.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("auth.account.title") }]}
      />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <h1 className="type-page-title text-peacock">{s.text("auth.account.title")}</h1>
        <SignOutButton label={s.text("auth.account.signout")} />
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
        <div className="print:hidden"><AccountNav label={s.text("acct.nav.label")} items={MENU.map(([key, href]) => ({ href, label: s.text(`acct.nav.${key}`) }))} /></div>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}

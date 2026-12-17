import type { ReactNode } from "react";
import { AccountNav } from "@/components/account/AccountNav";
import { SignOutButton } from "@/components/account/AccountForms";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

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

/**
 * The My Account frame: heading, side menu and sign out around a page. The account
 * pages get it from their layout. Membership and Help sit outside /account (guests
 * can read them), so they wrap their own content in it when the shopper is signed in.
 * There, the page has its own title, so this heading is not a second main heading.
 */
export async function AccountShell({ children, current }: { children: ReactNode; current?: string }) {
  const s = await getStrings();
  const home = { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href };
  const Heading = current ? "p" : "h1";
  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("auth.account.crumb.label")}
        items={current ? [home, { label: s.text("auth.account.title"), href: "/account" }, { label: current }] : [home, { label: s.text("auth.account.title") }]}
      />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <Heading className="type-page-title text-peacock">{s.text("auth.account.title")}</Heading>
        <SignOutButton label={s.text("auth.account.signout")} />
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
        <div className="print:hidden">
          <AccountNav label={s.text("acct.nav.label")} items={MENU.map(([key, href]) => ({ href, label: s.text(`acct.nav.${key}`) }))} />
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}

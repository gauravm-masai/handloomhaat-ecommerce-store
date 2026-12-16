import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { WishlistView } from "@/components/wishlist/WishlistView";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { getWishlist } from "@/modules/wishlist/service";

// A private page: it is read on every request and never shared between shoppers.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "My wishlist" };

export default async function WishlistPage() {
  const customerId = await getShopperId();
  // A guest signs in and comes back to the list.
  if (!customerId) redirect("/login?next=/wishlist");

  const [s, entries] = await Promise.all([getStrings(), getWishlist(customerId)]);

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("wishlist.crumb.label")}
        items={[
          { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
          { label: s.text("auth.account.title"), href: "/account" },
          { label: s.text("wishlist.crumb") },
        ]}
      />
      <WishlistView entries={entries} copy={s.group("wishlist")} shopHref={s.link("pdp.back.fallback").href} />
    </Container>
  );
}

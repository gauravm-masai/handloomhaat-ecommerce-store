import type { Metadata } from "next";
import { redirect } from "next/navigation";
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
  if (!customerId) redirect("/login?next=/account/wishlist");

  const [s, entries] = await Promise.all([getStrings(), getWishlist(customerId)]);

  return (
    <div>
      <WishlistView entries={entries} copy={s.group("wishlist")} shopHref={s.link("pdp.back.fallback").href} />
    </div>
  );
}

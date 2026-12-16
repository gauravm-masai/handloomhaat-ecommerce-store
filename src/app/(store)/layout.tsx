import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { WishlistProvider } from "@/components/wishlist/WishlistProvider";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { getSaved } from "@/modules/wishlist/service";

/** The shop's header and footer. Staff pages sit outside this group and never show them. */
export default async function StoreLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [s, customerId] = await Promise.all([getStrings(), getShopperId()]);
  const saved = customerId ? (await getSaved(customerId)).productIds : null;
  return (
    <WishlistProvider saved={saved} copy={s.group("wishlist")}>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </WishlistProvider>
  );
}

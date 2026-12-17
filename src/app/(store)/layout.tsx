import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { RecentProvider } from "@/components/recent/RecentProvider";
import { WishlistProvider } from "@/components/wishlist/WishlistProvider";
import { getShopperId, getVisitKey } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { getSaved } from "@/modules/wishlist/service";

/** The shop's header and footer. Staff pages sit outside this group and never show them. */
export default async function StoreLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [s, customerId, visit] = await Promise.all([getStrings(), getShopperId(), getVisitKey()]);
  const saved = customerId ? (await getSaved(customerId)).productIds : null;
  return (
    <WishlistProvider saved={saved} copy={s.group("wishlist")}>
      <RecentProvider owner={visit}>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </RecentProvider>
    </WishlistProvider>
  );
}

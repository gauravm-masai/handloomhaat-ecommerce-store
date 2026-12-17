import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Icon, type IconName } from "@/components/ui/Icon";
import { HeaderLogo } from "@/components/ui/Logo";
import { isBuilt } from "@/config/navigation";
import { getShopperId } from "@/lib/session";
import { getBagCount } from "@/modules/cart/service";
import { getHeaderNav } from "@/modules/content/nav";
import { getStrings } from "@/modules/content/strings";
import { getSaved } from "@/modules/wishlist/service";
import { HeaderShell } from "./HeaderShell";
import { MegaNav } from "./MegaNav";

// Below 640px only the account and bag stay in the row; the rest move into the menu.
const UTILITIES: { key: string; icon: IconName; hideOnPhone: boolean }[] = [
  { key: "header.stylist", icon: "sparkle", hideOnPhone: true },
  { key: "header.search", icon: "search", hideOnPhone: true },
  { key: "header.account", icon: "account", hideOnPhone: false },
  { key: "header.wishlist", icon: "wishlist", hideOnPhone: true },
  { key: "header.bag", icon: "bag", hideOnPhone: false },
];

/** One sticky row: logo, centred navigation, then the stylist, search, account, wishlist and bag (those that are built). All text and links come from the database. */
export async function SiteHeader() {
  const [entries, strings, customerId] = await Promise.all([getHeaderNav(), getStrings(), getShopperId()]);
  // A guest has no bag, so the count is zero and no badge shows.
  const bagCount = customerId ? await getBagCount(customerId) : 0;
  const stylist = strings.link("header.stylist");
  const savedCount = customerId ? (await getSaved(customerId)).count : 0;
  const utilities = UTILITIES.filter((u) => isBuilt(strings.link(u.key).href));
  return (
    <HeaderShell>
      <Container className="flex items-center justify-between gap-4 py-2 min-[90rem]:gap-6">
        <HeaderLogo />
        <MegaNav
          entries={entries}
          label={strings.text("header.nav")}
          menuLabel={strings.text("header.menu")}
          moreLabel={strings.text("header.more")}
          browseLabel={strings.text("header.browse")}
          moreLinks={[strings.link("header.recent")]}
          phoneLinks={utilities.filter((u) => u.hideOnPhone).map((u) => strings.link(u.key))}
        />
        <div className="flex items-center gap-1">
          {isBuilt(stylist.href) ? (
            <Link href={stylist.href} className={buttonClasses("secondary", "max-[90rem]:hidden min-h-11 px-4 no-underline whitespace-nowrap")}>
              <Icon name="sparkle" width={20} height={20} />
              {stylist.label}
            </Link>
          ) : null}
          {utilities.map(({ key, icon, hideOnPhone }) => {
            const link = strings.link(key);
            const stylistIcon = key === "header.stylist";
            const count = key === "header.bag" ? bagCount : key === "header.wishlist" ? savedCount : 0;
            const label = count > 0 ? strings.text(key === "header.bag" ? "cart.header.label" : "wishlist.header.label", { n: count }) : link.label;
            return (
              <Link
                key={key}
                href={link.href}
                aria-label={label}
                title={label}
                className={`relative grid size-11 place-items-center rounded-control text-peacock hover:bg-sage ${hideOnPhone ? "max-sm:hidden" : ""} ${stylistIcon ? "min-[90rem]:hidden" : ""}`}
              >
                <Icon name={icon} />
                {count > 0 ? (
                  <span aria-hidden="true" className="absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-madder px-1 text-xs font-semibold leading-5 text-ivory">
                    {count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </Container>
    </HeaderShell>
  );
}

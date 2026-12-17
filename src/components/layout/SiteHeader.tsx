import Link from "next/link";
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
  const tryOn = strings.link("header.tryon");
  const savedCount = customerId ? (await getSaved(customerId)).count : 0;
  const utilities = UTILITIES.filter((u) => isBuilt(strings.link(u.key).href));
  return (
    <HeaderShell>
      <div className="flex h-full items-center justify-between gap-5 px-[3.3%]">
        <HeaderLogo />
        <MegaNav
          entries={entries}
          label={strings.text("header.nav")}
          menuLabel={strings.text("header.menu")}
          browseLabel={strings.text("header.browse")}
          phoneLinks={utilities.filter((u) => u.hideOnPhone).map((u) => strings.link(u.key))}
        />
        <div className="flex items-center gap-[1vw]">
          {tryOn.href !== "#" ? (
            <Link href={tryOn.href} className="whitespace-nowrap text-[clamp(0.75rem,1vw,1rem)] font-semibold text-peacock no-underline transition-colors hover:text-madder max-xl:hidden">
              {tryOn.label}
            </Link>
          ) : null}
          {isBuilt(stylist.href) ? (
            <Link href={stylist.href} className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-[3px] bg-peacock px-[13px] py-2.5 text-[clamp(0.75rem,1vw,1rem)] font-semibold text-ivory no-underline transition-colors hover:bg-madder max-xl:hidden">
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
                className={`relative grid size-6 place-items-center text-peacock transition-colors hover:text-madder ${hideOnPhone ? "max-sm:hidden" : ""} ${stylistIcon ? "xl:hidden" : ""}`}
              >
                <Icon name={icon} />
                {count > 0 ? (
                  <span aria-hidden="true" className="absolute -right-2 -top-[7px] rounded-full bg-madder px-[5px] py-px text-[11px] font-semibold leading-normal text-ivory">
                    {count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
    </HeaderShell>
  );
}

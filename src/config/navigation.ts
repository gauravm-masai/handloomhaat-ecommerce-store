/*
 * Navigation from the approved homepage design. A link appears only once its
 * page exists: flip `live` to true in the same change that builds the page.
 */
export type NavLink = { label: string; href: string; live: boolean };

export const headerLinks: NavLink[] = [
  { label: "Sarees", href: "/sarees", live: false },
  { label: "Ethnic wear", href: "/ethnic-wear", live: false },
  { label: "Weaves", href: "/weaves", live: false },
  { label: "Regions", href: "/regions", live: false },
  { label: "Our weavers", href: "/weavers", live: false },
  { label: "Ask a stylist", href: "/stylist", live: false },
];

export const footerGroups: { title: string; links: NavLink[] }[] = [
  { title: "Shop", links: [{ label: "All sarees", href: "/sarees", live: false }] },
  {
    title: "Discover",
    links: [
      { label: "Weaves", href: "/weaves", live: false },
      { label: "Regions", href: "/regions", live: false },
      { label: "Our weavers", href: "/weavers", live: false },
    ],
  },
  { title: "Help", links: [] },
];

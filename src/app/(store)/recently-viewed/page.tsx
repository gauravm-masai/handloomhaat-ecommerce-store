import type { Metadata } from "next";
import { RecentView } from "@/components/recent/RecentView";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

// Open to guests. The list itself lives in the visitor's tab, so the server draws only the frame.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Recently viewed" };

export default async function RecentlyViewedPage({ searchParams }: { searchParams: Promise<{ category?: string | string[] }> }) {
  const [s, { category }] = await Promise.all([getStrings(), searchParams]);
  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("recent.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("recent.crumb") }]}
      />
      <RecentView
        copy={s.group("recent")}
        quick={{
          open: s.text("listing.quick.open"),
          label: s.text("listing.quick.label"),
          close: s.text("listing.quick.close"),
          sizes: s.text("listing.quick.sizes"),
          colour: s.text("listing.quick.colour"),
          maker: s.text("listing.quick.maker"),
          other: s.text("listing.quick.other"),
          full: s.text("listing.quick.full"),
          from: s.text("common.from"),
        }}
        shopHref={s.link("pdp.back.fallback").href}
        initialCategory={typeof category === "string" ? category : ""}
      />
    </Container>
  );
}

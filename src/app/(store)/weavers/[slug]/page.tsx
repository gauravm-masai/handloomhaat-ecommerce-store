import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { PortfolioViewer } from "@/components/weaver/PortfolioViewer";
import { MoreWeavers, WeaverCraft, WeaverHero, WeaverPieces, WeaverWork } from "@/components/weaver/WeaverSections";
import { pluralise } from "@/lib/plural";
import { getStrings } from "@/modules/content/strings";
import { getWeaver } from "@/modules/storefront/weaver";

// Read on every request: a story, photograph or product change shows on the next load.
export const dynamic = "force-dynamic";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const weaver = await getWeaver((await params).slug);
  return weaver ? { title: weaver.name, description: weaver.story } : {};
}

export default async function WeaverPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const [weaver, s] = await Promise.all([getWeaver(slug), getStrings()]);
  if (!weaver) notFound();

  const trail = [
    { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
    { label: s.text("weaver.crumb.weavers"), href: s.link("weaver.crumb.weavers").href },
    { label: weaver.name },
  ];
  const piecesText = (n: number) => pluralise({ one: s.text("directory.pieces.one"), other: s.text("directory.pieces.other") }, n);
  const catalogueTitle = (name: string) => s.text("weaver.viewer.catalogue", { name });
  // The viewer shows the artist's work first, then catalogue views, in the order the grid shows them.
  const slides = [...weaver.portfolio, ...weaver.catalogueViews].map((x) => ({
    url: x.url,
    alt: x.alt,
    title: x.kind === "catalogue" ? catalogueTitle(x.productName ?? x.title) : x.title,
  }));

  return (
    <PortfolioViewer
      slides={slides}
      copy={{
        close: s.text("weaver.viewer.close"),
        previous: s.text("weaver.viewer.previous"),
        next: s.text("weaver.viewer.next"),
        counter: s.text("weaver.viewer.counter"),
      }}
    >
      <Container>
        <Breadcrumb label={s.text("listing.crumb.label")} items={trail} />
      </Container>
      <WeaverHero
        weaver={weaver}
        copy={{ label: s.text("weaver.hero.label"), skills: s.text("weaver.skills"), shop: s.text("weaver.hero.shop"), portfolio: s.text("weaver.hero.portfolio"), noPicture: s.text("directory.placeholder.label") }}
      />
      <WeaverPieces
        weaver={weaver}
        copy={{
          label: s.text("weaver.pieces.label"),
          heading: s.text("weaver.pieces.heading", { name: weaver.name.split(" ")[0] }),
          count: piecesText(weaver.products.length),
          none: s.text("weaver.products.none", { name: weaver.name }),
          from: s.text("common.from"),
          view: s.text("weaver.pieces.view"),
          alternativesHeading: s.text("weaver.alternatives.heading", { name: weaver.name.split(" ")[0] }),
          browseAll: s.text("weaver.alternatives.all"),
        }}
      />
      <WeaverCraft
        weaver={weaver}
        copy={{
          label: s.text("weaver.craft.label"),
          explore: s.text("weaver.craft.explore", { name: weaver.craft?.productName ?? "" }),
          enlarge: s.text("weaver.craft.enlarge"),
          enlargeLabel: s.text("weaver.craft.enlargeLabel"),
        }}
      />
      <WeaverWork
        weaver={weaver}
        catalogueTitle={catalogueTitle}
        copy={{
          label: s.text("weaver.work.label"),
          heading: s.text("weaver.work.heading"),
          hint: s.text("weaver.work.hint"),
          open: s.text("weaver.work.open"),
          credit: s.text("weaver.work.credit"),
        }}
      />
      <MoreWeavers
        weaver={weaver}
        pieces={piecesText}
        noPicture={s.text("directory.placeholder.label")}
        copy={{ heading: s.text("weaver.more.heading"), all: s.link("weaver.more.all") }}
      />
    </PortfolioViewer>
  );
}

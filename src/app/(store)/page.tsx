import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { CampaignHero } from "@/components/home/CampaignHero";
import { FeaturedCollections } from "@/components/home/FeaturedCollections";
import { getFeaturedCollections } from "@/modules/storefront/featured";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { ColourExplorer } from "@/components/home/ColourExplorer";
import { MakerStory } from "@/components/home/MakerStory";
import { OccasionEdit } from "@/components/home/OccasionEdit";
import { ProductShowcase } from "@/components/home/ProductShowcase";
import { RegionExplorer } from "@/components/home/RegionExplorer";
import { isBuilt } from "@/config/navigation";
import { StylistBand } from "@/components/home/StylistBand";
import { TextileExplorer } from "@/components/home/TextileExplorer";
import { getStrings } from "@/modules/content/strings";
import { getHeroSlides } from "@/modules/storefront/hero";
import { getIndiaOutline } from "@/modules/storefront/map";
import {
  getCategoryTiles,
  getColours,
  getEditorsPicks,
  getFabricTiles,
  getHomeSections,
  getMakerStory,
  getNewArrivals,
  getOccasions,
  getRegions,
  getStylistImage,
  getWeaveTiles,
} from "@/modules/storefront/home";

// Read on every request: an edit made by staff shows on the next load.
export const dynamic = "force-dynamic";

/** Cookie that marks a returning visitor. Anonymous, holds no identity. */
const VISIT_COOKIE = "hh_visited";

export default async function Home() {
  const firstVisit = !(await cookies()).has(VISIT_COOKIE);
  const [strings, slides, order] = await Promise.all([
    getStrings(),
    getHeroSlides(new Date(), firstVisit),
    getHomeSections(),
  ]);
  const s = strings;
  const pieces = { one: s.text("common.pieces.one"), other: s.text("common.pieces.other") };

  const sections: Record<string, () => Promise<ReactNode>> = {
    weaves: async () => {
      const [weaves, fabrics] = await Promise.all([getWeaveTiles(), getFabricTiles()]);
      return (
        <TextileExplorer
          weaves={weaves}
          fabrics={fabrics}
          copy={{
            heading: s.text("home.weaves.heading"),
            byWeave: s.text("home.weaves.tab.weave"),
            byFabric: s.text("home.weaves.tab.fabric"),
            tabsLabel: s.text("home.weaves.tabs"),
            viewWeaves: s.link("home.weaves.viewAll"),
            viewFabrics: s.link("home.fabrics.viewAll"),
            pieces: pieces,
            shop: s.text("home.weaves.shop"),
            craft: s.text("home.weaves.craft"),
          }}
        />
      );
    },
    shop: async () => {
      const [arrivals, picks] = await Promise.all([getNewArrivals(), getEditorsPicks()]);
      return (
        <ProductShowcase
          arrivals={arrivals}
          picks={picks}
          copy={{
            heading: s.text("home.shop.heading"),
            arrivals: s.text("home.shop.tab.arrivals"),
            picks: s.text("home.shop.tab.picks"),
            tabsLabel: s.text("home.shop.tabs"),
            from: s.text("common.from"),
            shopAll: s.link("home.shop.all"),
            quick: {
              open: s.text("listing.quick.open"),
              label: s.text("listing.quick.label"),
              close: s.text("listing.quick.close"),
              sizes: s.text("listing.quick.sizes"),
              colour: s.text("listing.quick.colour"),
              maker: s.text("listing.quick.maker"),
              other: s.text("listing.quick.other"),
              full: s.text("listing.quick.full"),
              from: s.text("common.from"),
            },
          }}
        />
      );
    },
    categories: async () => (
      <CategoryGrid
        tiles={await getCategoryTiles()}
        copy={{ heading: s.text("home.categories.heading"), all: s.link("home.categories.all"), pieces: pieces }}
      />
    ),
    stylist: async () =>
      isBuilt(s.link("home.stylist.cta").href) ? (
        <StylistBand
          image={await getStylistImage()}
          copy={{
            label: s.text("home.stylist.label"),
            heading: s.text("home.stylist.heading"),
            body: s.text("home.stylist.body"),
            cta: s.link("home.stylist.cta"),
          }}
        />
      ) : null,
    occasions: async () => (
      <OccasionEdit
        occasions={await getOccasions()}
        copy={{
          heading: s.text("home.occasions.heading"),
          tabsLabel: s.text("home.occasions.tabs"),
          shop: s.text("home.occasions.shop"),
          view: s.text("home.occasions.view"),
          pieces: pieces,
        }}
      />
    ),
    regions: async () => (
      <RegionExplorer
        regions={await getRegions()}
        outline={await getIndiaOutline().catch(() => null)}
        copy={{
          heading: s.text("home.regions.heading"),
          choose: s.text("home.regions.choose"),
          shop: s.text("home.regions.shop"),
          meet: s.text("home.regions.meet"),
          makers: s.text("home.regions.makers"),
          mapCredit: s.text("home.regions.mapCredit"),
          pieces: pieces,
        }}
      />
    ),
    colours: async () => (
      <ColourExplorer
        colours={await getColours()}
        copy={{
          heading: s.text("home.colours.heading"),
          tabsLabel: s.text("home.colours.tabs"),
          all: s.link("home.colours.all"),
          shop: s.text("home.colours.shop"),
          pieces: pieces,
        }}
      />
    ),
    maker: async () => (
      <MakerStory
        maker={await getMakerStory()}
        copy={{ label: s.text("home.maker.label"), meet: s.link("home.maker.meet"), region: s.link("home.maker.region") }}
      />
    ),
  };

  const rendered = await Promise.all(
    order.map(async (key) => ({ key, node: (await sections[key]?.()) ?? null })),
  );

  const featured = await getFeaturedCollections();

  return (
    // The wireframe centres the whole page in 1680px, with its sections inset 5.3% at each side.
    <div className="mx-auto max-w-[105rem]">
      <CampaignHero
        slides={slides}
        visitCookie={VISIT_COOKIE}
        labels={{
          region: s.text("home.hero.region"),
          previous: s.text("home.hero.previous"),
          next: s.text("home.hero.next"),
          pause: s.text("home.hero.pause"),
          play: s.text("home.hero.play"),
          slide: s.text("home.hero.slide"),
        }}
      />
      <FeaturedCollections collections={featured} />
      {rendered.map(({ key, node }) => (
        <div key={key}>{node}</div>
      ))}
    </div>
  );
}

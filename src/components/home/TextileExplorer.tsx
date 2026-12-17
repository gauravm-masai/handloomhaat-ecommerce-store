import Link from "next/link";
import { Tabs } from "@/components/ui/Tabs";
import { pluralise, type Plural } from "@/lib/plural";
import { h2, line, section } from "./styles";
import { Tile } from "./Tile";
import type { TextileTile } from "@/modules/storefront/home";

type Copy = {
  heading: string;
  byWeave: string;
  byFabric: string;
  tabsLabel: string;
  viewWeaves: { label: string; href: string };
  viewFabrics: { label: string; href: string };
  pieces: Plural;
  shop: string;
  craft: string;
};

/** Close-ups of weaves, with a tab for fabrics in the same space. Hidden when neither has anything to show. */
export function TextileExplorer({ weaves, fabrics, copy }: { weaves: TextileTile[]; fabrics: TextileTile[]; copy: Copy }) {
  const items = [
    { id: "weave", label: copy.byWeave, tiles: weaves, link: copy.viewWeaves },
    { id: "fabric", label: copy.byFabric, tiles: fabrics, link: copy.viewFabrics },
  ].filter((i) => i.tiles.length > 0);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="home-textiles" id="weaves" className={`${section} mt-[50px]`}>
      <Tabs
        label={copy.tabsLabel}
        variant="line"
        hashes={{ "#weaves": "weave" }}
        lead={
          <h2 id="home-textiles" className={h2}>
            {copy.heading}
          </h2>
        }
        items={items.map((i) => ({
          id: i.id,
          label: i.label,
          trail: (
            <Link href={i.link.href} className={line}>
              {i.link.label}
            </Link>
          ),
          panel: (
            <ul className="grid grid-cols-2 gap-x-5 gap-y-[30px] lg:grid-cols-4">
              {i.tiles.map((t) => (
                <Tile
                  key={t.name}
                  href={t.shopHref}
                  name={t.name}
                  meta={t.origin ?? pluralise(copy.pieces, t.pieces)}
                  image={t.image}
                  description={t.description}
                  links={[
                    { label: copy.shop, href: t.shopHref },
                    { label: copy.craft, href: t.craftHref },
                  ]}
                  sizes="(min-width: 1024px) 24vw, 46vw"
                />
              ))}
            </ul>
          ),
        }))}
      />
    </section>
  );
}

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { Tabs } from "@/components/ui/Tabs";
import { pluralise, type Plural } from "@/lib/plural";
import { SectionHeading } from "./SectionHeading";
import type { TextileTile } from "@/modules/storefront/home";
import { Container } from "@/components/ui/Container";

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

function Tile({ tile, copy }: { tile: TextileTile; copy: Copy }) {
  return (
    <li className="group relative aspect-[4/5] overflow-hidden rounded-panel bg-sage">
      {tile.image ? (
        <Image src={tile.image.url} srcSet={tile.image.srcSet} alt={tile.image.alt} fill sizes="(min-width: 1024px) 24vw, 46vw" className="object-cover" />
      ) : null}
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-ivory p-4">
        <h3 className="type-body font-semibold text-peacock">{tile.name}</h3>
        <p className="type-label text-muted">
          {[tile.origin, pluralise(copy.pieces, tile.pieces)].filter(Boolean).join(" · ")}
        </p>
        {/* Revealed on hover or keyboard focus; always present for screen readers. */}
        <div className="grid gap-2 overflow-hidden transition-[max-height,opacity] duration-150 max-lg:max-h-none lg:max-h-0 lg:opacity-0 lg:group-focus-within:max-h-40 lg:group-focus-within:opacity-100 lg:group-hover:max-h-40 lg:group-hover:opacity-100">
          {tile.description ? <p className="type-label text-ink">{tile.description}</p> : null}
          <p className="type-label flex gap-4 font-semibold">
            <Link href={tile.shopHref} className="text-peacock underline underline-offset-4">
              {copy.shop}
              <span className="sr-only"> {tile.name}</span>
            </Link>
            <Link href={tile.craftHref} className="text-peacock underline underline-offset-4">
              {copy.craft}
              <span className="sr-only"> {tile.name}</span>
            </Link>
          </p>
        </div>
      </div>
    </li>
  );
}

/** Close-ups of weaves, with a tab for fabrics in the same space. Hidden when neither has anything to show. */
export function TextileExplorer({ weaves, fabrics, copy }: { weaves: TextileTile[]; fabrics: TextileTile[]; copy: Copy }) {
  const items = [
    { id: "weave", label: copy.byWeave, tiles: weaves, link: copy.viewWeaves },
    { id: "fabric", label: copy.byFabric, tiles: fabrics, link: copy.viewFabrics },
  ].filter((i) => i.tiles.length > 0);
  if (items.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="home-textiles" id="weaves" className="scroll-mt-24 py-12 lg:py-16">
      <SectionHeading id="home-textiles" title={copy.heading} />
      <Tabs
        label={copy.tabsLabel}
        items={items.map((i) => ({
          id: i.id,
          label: i.label,
          panel: (
            <>
              <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
                {i.tiles.map((t) => (
                  <Tile key={t.name} tile={t} copy={copy} />
                ))}
              </ul>
              <p className="mt-6">
                <Link href={i.link.href} className="type-body font-semibold text-peacock underline underline-offset-4">
                  {i.link.label}
                </Link>
              </p>
            </>
          ),
        }))}
      />
    </Container>
  );
}

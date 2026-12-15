import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { pluralise, type Plural } from "@/lib/plural";
import { SectionHeading } from "./SectionHeading";
import type { CategoryTile } from "@/modules/storefront/home";

type Copy = { heading: string; all: { label: string; href: string }; pieces: Plural };

/** One larger tile followed by portrait tiles. Any number of categories fits. */
export function CategoryGrid({ tiles, copy }: { tiles: CategoryTile[]; copy: Copy }) {
  if (tiles.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="home-categories" className="py-12 lg:py-16">
      <SectionHeading id="home-categories" title={copy.heading} link={copy.all} />
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:gap-6">
        {tiles.map((tile) => (
          <li key={tile.href}>
            <Link href={tile.href} className="group relative block aspect-[4/5] overflow-hidden rounded-panel bg-sage no-underline lg:aspect-auto lg:h-full lg:min-h-96">
              {tile.image ? (
                <Image src={tile.image.url} srcSet={tile.image.srcSet} alt="" fill sizes="(min-width: 1024px) 30vw, 46vw" className="object-cover transition-transform duration-150 group-hover:scale-[1.02]" />
              ) : null}
              <span className="absolute inset-x-0 bottom-0 flex flex-col bg-ivory p-4">
                <span className="type-body font-semibold text-peacock">{tile.name}</span>
                <span className="type-label text-muted">{pluralise(copy.pieces, tile.pieces)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}

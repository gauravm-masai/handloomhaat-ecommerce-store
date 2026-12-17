import { pluralise, type Plural } from "@/lib/plural";
import { SectionHeading } from "./SectionHeading";
import { section } from "./styles";
import { Tile } from "./Tile";
import type { CategoryTile } from "@/modules/storefront/home";

type Copy = { heading: string; all: { label: string; href: string }; pieces: Plural };

/** One larger tile followed by three more. Any number of categories fits. */
export function CategoryGrid({ tiles, copy }: { tiles: CategoryTile[]; copy: Copy }) {
  if (tiles.length === 0) return null;
  return (
    <section aria-labelledby="home-categories" className={section}>
      <SectionHeading id="home-categories" title={copy.heading} link={copy.all} />
      <ul className="grid grid-cols-2 gap-x-5 gap-y-[30px] lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        {tiles.map((tile) => (
          <Tile key={tile.href} href={tile.href} name={tile.name} meta={pluralise(copy.pieces, tile.pieces)} image={tile.image} sizes="(min-width: 1024px) 30vw, 46vw" />
        ))}
      </ul>
    </section>
  );
}

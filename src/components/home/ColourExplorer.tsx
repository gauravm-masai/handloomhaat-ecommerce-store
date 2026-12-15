import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Tabs } from "@/components/ui/Tabs";
import { pluralise, type Plural } from "@/lib/plural";
import { SectionHeading } from "./SectionHeading";
import type { ColourPanel } from "@/modules/storefront/home";

type Copy = { heading: string; tabsLabel: string; all: { label: string; href: string }; shop: string; pieces: Plural };

/** Swatches are small crops of real photographs in that colour, so no colour value lives in code. */
export function ColourExplorer({ colours, copy }: { colours: ColourPanel[]; copy: Copy }) {
  if (colours.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="home-colours" className="py-12 lg:py-16">
      <SectionHeading id="home-colours" title={copy.heading} link={copy.all} />
      <Tabs
        label={copy.tabsLabel}
        items={colours.map((c) => ({
          id: c.name,
          label: c.name,
          thumbnail: c.swatch?.url,
          panel: (
            <div className="grid overflow-hidden rounded-panel bg-sage lg:grid-cols-2">
              <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-80">
                {c.leadImage ? <Image src={c.leadImage.url} srcSet={c.leadImage.srcSet} alt={c.leadImage.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" /> : null}
              </div>
              <div className="flex flex-col justify-center gap-4 p-6 lg:p-12">
                <p className="type-label font-semibold uppercase tracking-widest text-madder">{c.name}</p>
                {c.lead ? (
                  <h3 className="type-section text-peacock">
                    <Link href={c.lead.href} className="text-peacock no-underline hover:underline">
                      {c.lead.name}
                    </Link>
                  </h3>
                ) : null}
                <p className="type-label text-muted">{pluralise(copy.pieces, c.pieces)}</p>
                <p>
                  <Link href={c.shopHref} className={buttonClasses("primary", "no-underline")}>
                    {copy.shop.replace("{name}", c.name)}
                  </Link>
                </p>
              </div>
            </div>
          ),
        }))}
      />
    </Container>
  );
}

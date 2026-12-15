import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Tabs } from "@/components/ui/Tabs";
import { pluralise, type Plural } from "@/lib/plural";
import { SectionHeading } from "./SectionHeading";
import type { OccasionPanel } from "@/modules/storefront/home";

type Copy = { heading: string; tabsLabel: string; shop: string; view: string; pieces: Plural };

export function OccasionEdit({ occasions, copy }: { occasions: OccasionPanel[]; copy: Copy }) {
  if (occasions.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="home-occasions" className="py-12 lg:py-16">
      <SectionHeading id="home-occasions" title={copy.heading} />
      <Tabs
        label={copy.tabsLabel}
        items={occasions.map((o) => ({
          id: o.name,
          label: o.name,
          panel: (
            <div className="grid overflow-hidden rounded-panel bg-sage lg:grid-cols-2">
              <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-96">
                {o.image ? <Image src={o.image.url} srcSet={o.image.srcSet} alt={o.image.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" /> : null}
              </div>
              <div className="flex flex-col justify-center gap-4 p-6 lg:p-12">
                <p className="type-label font-semibold uppercase tracking-widest text-madder">{o.name}</p>
                <h3 className="type-section text-peacock">{o.lead?.name ?? o.name}</h3>
                {o.description ? <p className="type-body measure">{o.description}</p> : null}
                <p className="type-label text-muted">{pluralise(copy.pieces, o.pieces)}</p>
                <div className="flex flex-wrap items-center gap-4">
                  <Link href={o.shopHref} className={buttonClasses("primary", "no-underline")}>
                    {copy.shop.replace("{name}", o.name.toLowerCase())}
                  </Link>
                  {o.lead ? (
                    <Link href={o.lead.href} className="type-body font-semibold text-peacock underline underline-offset-4">
                      {copy.view}
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          ),
        }))}
      />
    </Container>
  );
}

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { SelectPanels } from "@/components/ui/SelectPanels";
import { pluralise, type Plural } from "@/lib/plural";
import { SectionHeading } from "./SectionHeading";
import type { RegionPanel } from "@/modules/storefront/home";

type Copy = { heading: string; choose: string; shop: string; meet: string; makers: string; pieces: Plural; mapCredit: string };

/** The India outline with a marker per state, a state dropdown and a detail panel. Marker and dropdown stay in step. */
export function RegionExplorer({ regions, copy, outline }: { regions: RegionPanel[]; copy: Copy; outline: string | null }) {
  if (regions.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="home-regions" id="regions" className="scroll-mt-24 py-12 lg:py-16">
      <SectionHeading id="home-regions" title={copy.heading} />
      <SelectPanels
        label={copy.choose}
        map={outline ? <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: outline }} /> : undefined}
        mapCredit={outline ? copy.mapCredit : undefined}
        items={regions.map((r) => ({
          id: r.name,
          label: r.name,
          marker: r.marker,
          panel: (
            <div className="grid overflow-hidden rounded-panel bg-sage lg:grid-cols-2">
              <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-80">
                {r.image ? <Image src={r.image.url} srcSet={r.image.srcSet} alt={r.image.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" /> : null}
              </div>
              <div className="flex flex-col gap-4 p-6 lg:p-12">
                <h3 className="type-section text-peacock">{r.name}</h3>
                {r.description ? <p className="type-body measure">{r.description}</p> : null}
                <p className="type-body font-medium">{r.weaves.join(" · ")}</p>
                <p className="type-label text-muted">{pluralise(copy.pieces, r.pieces)}</p>
                {r.makers.length > 0 ? (
                  <p className="type-label">
                    <span className="font-semibold">{copy.makers} </span>
                    {r.makers.map((m, i) => (
                      <span key={m.href}>
                        {i > 0 ? ", " : ""}
                        <Link href={m.href} className="text-peacock underline">
                          {m.name}
                        </Link>
                      </span>
                    ))}
                  </p>
                ) : null}
                <p>
                  <Link href={r.shopHref} className={buttonClasses("primary", "no-underline")}>
                    {copy.shop.replace("{name}", r.name)}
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

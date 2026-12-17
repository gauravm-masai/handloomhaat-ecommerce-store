import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { SelectPanels } from "@/components/ui/SelectPanels";
import { pluralise, type Plural } from "@/lib/plural";
import { h2, h3, line, section } from "./styles";
import type { RegionPanel } from "@/modules/storefront/home";

type Copy = { heading: string; choose: string; shop: string; meet: string; makers: string; pieces: Plural; mapCredit: string };

/** The India outline with a marker per state, a state dropdown and a detail panel. Marker and dropdown stay in step. */
export function RegionExplorer({ regions, copy, outline }: { regions: RegionPanel[]; copy: Copy; outline: string | null }) {
  if (regions.length === 0) return null;
  return (
    <section aria-labelledby="home-regions" id="regions" className={section}>
      <SelectPanels
        label={copy.choose}
        lead={
          <h2 id="home-regions" className={h2}>
            {copy.heading}
          </h2>
        }
        map={outline ? <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: outline }} /> : undefined}
        mapCredit={outline ? copy.mapCredit : undefined}
        items={regions.map((r) => ({
          id: r.name,
          label: r.name,
          marker: r.marker,
          panel: (
            <div className="p-6 lg:p-[9%] [&_p]:my-5 [&_p]:max-w-[54ch] [&_p]:text-tobacco">
              <div className="relative h-[290px]">
                {r.image ? <Image src={r.image.url} srcSet={r.image.srcSet} alt={r.image.alt} fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover object-[50%_28%]" /> : null}
              </div>
              <h3 className={`${h3} mt-5`}>{r.name}</h3>
              {r.description ? <p className="text-[15px]">{r.description}</p> : null}
              <p className="text-[15px]">{r.weaves.join(" · ")}</p>
              <p className="!my-0 text-[13px] !text-taupe">{pluralise(copy.pieces, r.pieces)}</p>
              {r.makers.length > 0 ? (
                <p className="text-[15px]">
                  <span className="font-semibold">{copy.makers} </span>
                  {r.makers.map((m, i) => (
                    <span key={m.href}>
                      {i > 0 ? ", " : ""}
                      <Link href={m.href} className="text-peacock underline hover:text-madder">
                        {m.name}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : null}
              <div className="flex items-center gap-5">
                <Link href={r.shopHref} className={line}>
                  {copy.shop.replace("{name}", r.name)}
                </Link>
              </div>
            </div>
          ),
        }))}
      />
    </section>
  );
}

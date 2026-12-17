import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { Tabs } from "@/components/ui/Tabs";
import { pluralise, type Plural } from "@/lib/plural";
import { btn, h2, label, line, panel, section, split, splitPicture } from "./styles";
import type { OccasionPanel } from "@/modules/storefront/home";

type Copy = { heading: string; tabsLabel: string; shop: string; view: string; pieces: Plural };

export function OccasionEdit({ occasions, copy }: { occasions: OccasionPanel[]; copy: Copy }) {
  if (occasions.length === 0) return null;
  return (
    <section aria-labelledby="home-occasions" className={section}>
      <Tabs
        label={copy.tabsLabel}
        variant="line"
        lead={
          <h2 id="home-occasions" className={h2}>
            {copy.heading}
          </h2>
        }
        items={occasions.map((o) => ({
          id: o.name,
          label: o.name,
          panel: (
            <div className={split}>
              <div className={splitPicture}>
                {o.image ? <Image src={o.image.url} srcSet={o.image.srcSet} alt={o.image.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover object-[50%_25%]" /> : null}
              </div>
              <div className={panel}>
                <p className={label}>{o.name}</p>
                <h3 className={h2}>{o.lead?.name ?? o.name}</h3>
                {o.description ? <p className="text-[15px]">{o.description}</p> : null}
                <p className="text-[13px] !text-taupe">{pluralise(copy.pieces, o.pieces)}</p>
                <div className="mt-5 flex flex-wrap items-center gap-5">
                  <Link href={o.shopHref} className={btn}>
                    {copy.shop.replace("{name}", o.name.toLowerCase())}
                  </Link>
                  {o.lead ? (
                    <Link href={o.lead.href} className={line}>
                      {copy.view}
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          ),
        }))}
      />
    </section>
  );
}

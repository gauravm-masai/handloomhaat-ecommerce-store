import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { Tabs } from "@/components/ui/Tabs";
import { pluralise, type Plural } from "@/lib/plural";
import { SectionHeading } from "./SectionHeading";
import { btn, h2, label, panel, section, split, splitPicture } from "./styles";
import type { ColourPanel } from "@/modules/storefront/home";

type Copy = { heading: string; tabsLabel: string; all: { label: string; href: string }; shop: string; pieces: Plural };

/** Swatches are small crops of real photographs in that colour, so no colour value lives in code. */
export function ColourExplorer({ colours, copy }: { colours: ColourPanel[]; copy: Copy }) {
  if (colours.length === 0) return null;
  return (
    <section aria-labelledby="home-colours" className={section}>
      <SectionHeading id="home-colours" title={copy.heading} link={copy.all} />
      <Tabs
        label={copy.tabsLabel}
        variant="swatch"
        items={colours.map((c) => ({
          id: c.name,
          label: c.name,
          thumbnail: c.swatch?.url,
          panel: (
            <div className={split}>
              <div className={splitPicture}>
                {c.leadImage ? <Image src={c.leadImage.url} srcSet={c.leadImage.srcSet} alt={c.leadImage.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover object-[50%_25%]" /> : null}
              </div>
              <div className={panel}>
                <p className={label}>{c.name}</p>
                {c.lead ? (
                  <h3 className={h2}>
                    <Link href={c.lead.href} className="text-peacock no-underline hover:text-madder">
                      {c.lead.name}
                    </Link>
                  </h3>
                ) : null}
                <p className="text-[13px] !text-taupe">{pluralise(copy.pieces, c.pieces)}</p>
                <p>
                  <Link href={c.shopHref} className={btn}>
                    {copy.shop.replace("{name}", c.name)}
                  </Link>
                </p>
              </div>
            </div>
          ),
        }))}
      />
    </section>
  );
}

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { craftHref, type CraftSummary } from "@/modules/editorial/queries";

/** One link per craft: a detail photograph, the town and state, the weave and its technique. */
export function CraftCard({ craft, explore }: { craft: CraftSummary; explore: string }) {
  return (
    <Link href={craftHref(craft.slug)} className="group flex flex-col gap-3 text-ink no-underline">
      <div className="relative aspect-[3/2] overflow-hidden rounded-panel bg-sage">
        {craft.image ? <Image src={craft.image.url} srcSet={craft.image.srcSet} alt={craft.image.alt} fill sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 100vw" className="object-cover" /> : null}
      </div>
      <p className="type-label font-semibold uppercase tracking-widest text-madder">{[craft.towns.slice(0, 2).join(", "), craft.states.join(", ")].filter(Boolean).join(" · ")}</p>
      <h2 className="type-section text-peacock group-hover:underline group-hover:underline-offset-4">{craft.name}</h2>
      <p className="type-body">{[craft.techniques.slice(0, 2).join(", "), craft.fabrics.join(", ")].filter(Boolean).join(" · ")}</p>
      <span className="type-label font-semibold text-peacock">{explore}</span>
    </Link>
  );
}

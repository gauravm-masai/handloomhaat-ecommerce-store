import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import type { MakerStory as Maker } from "@/modules/storefront/home";

type Copy = { label: string; meet: { label: string; href: string }; region: { label: string; href: string } };

/** "Behind the loom": the maker's own photograph and story, from the same weaver record as their pages. */
export function MakerStory({ maker, copy }: { maker: Maker | null; copy: Copy }) {
  if (!maker) return null;
  return (
    <section aria-labelledby="home-maker" className="mx-auto mt-12 grid max-w-page lg:mt-16 lg:grid-cols-2">
      <div className="relative aspect-[4/3] bg-sage lg:aspect-auto lg:min-h-96">
        {maker.image ? <Image src={maker.image.url} srcSet={maker.image.srcSet} alt={maker.image.alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" /> : null}
      </div>
      <div className="flex flex-col justify-center gap-4 bg-sage p-6 lg:p-12">
        <p className="type-label font-semibold uppercase tracking-widest text-madder">{copy.label}</p>
        <h2 id="home-maker" className="type-page-title text-peacock">
          <Link href={maker.href} className="text-peacock no-underline hover:underline">
            {maker.name}
          </Link>
        </h2>
        <p className="type-body font-medium">
          {maker.location}, {maker.state}
        </p>
        <p className="type-body measure">{maker.story}</p>
        <div className="flex flex-wrap items-center gap-4">
          <Link href={copy.meet.href} className={buttonClasses("primary", "no-underline")}>
            {copy.meet.label}
          </Link>
          <Link href={copy.region.href} className="type-body font-semibold text-peacock underline underline-offset-4">
            {copy.region.label}
          </Link>
        </div>
      </div>
    </section>
  );
}

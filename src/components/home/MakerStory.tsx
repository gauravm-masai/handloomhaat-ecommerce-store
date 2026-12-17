import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { btn, h2, label, line, panel, section, split, splitPicture } from "./styles";
import { cn } from "@/lib/cn";
import type { MakerStory as Maker } from "@/modules/storefront/home";

type Copy = { label: string; meet: { label: string; href: string }; region: { label: string; href: string } };

/** "Behind the loom": the maker's own photograph and story, from the same weaver record as their pages. */
export function MakerStory({ maker, copy }: { maker: Maker | null; copy: Copy }) {
  if (!maker) return null;
  return (
    <section aria-labelledby="home-maker" className={cn(section, split)}>
      <div className={splitPicture}>
        {maker.image ? <Image src={maker.image.url} srcSet={maker.image.srcSet} alt={maker.image.alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover object-[50%_25%]" /> : null}
      </div>
      <div className={panel}>
        <p className={label}>{copy.label}</p>
        <h2 id="home-maker" className={h2}>
          <Link href={maker.href} className="text-peacock no-underline hover:text-madder">
            {maker.name}
          </Link>
        </h2>
        <p className="text-[15px]">
          {maker.location}, {maker.state}
        </p>
        <p className="text-[15px]">{maker.story}</p>
        <div className="mt-5 flex flex-wrap items-center gap-5">
          <Link href={copy.meet.href} className={btn}>
            {copy.meet.label}
          </Link>
          <Link href={copy.region.href} className={line}>
            {copy.region.label}
          </Link>
        </div>
      </div>
    </section>
  );
}

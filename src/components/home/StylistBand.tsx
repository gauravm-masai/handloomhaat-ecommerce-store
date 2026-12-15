import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Picture } from "@/modules/storefront/catalogue";

type Copy = { label: string; heading: string; body: string; cta: { label: string; href: string } };

/** The dark Peacock band that opens the same stylist as the header. */
export function StylistBand({ image, copy }: { image: Picture | null; copy: Copy }) {
  return (
    <section aria-labelledby="home-stylist" data-surface="peacock" className="my-12 bg-peacock text-ivory lg:my-16">
      <div className="mx-auto grid max-w-page lg:grid-cols-2">
        <div className="flex flex-col justify-center gap-4 px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <p className="type-label font-semibold uppercase tracking-widest">{copy.label}</p>
          <h2 id="home-stylist" className="type-page-title max-w-[16ch]">
            {copy.heading}
          </h2>
          <p className="type-body measure">{copy.body}</p>
          <p>
            <Link href={copy.cta.href} className={buttonClasses("secondary", "border-ivory text-ivory no-underline hover:bg-ivory hover:text-peacock")}>
              <Icon name="sparkle" width={20} height={20} />
              {copy.cta.label}
            </Link>
          </p>
        </div>
        {image ? (
          <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-96">
            <Image src={image.url} srcSet={image.srcSet} alt={image.alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
          </div>
        ) : null}
      </div>
    </section>
  );
}

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import type { Picture } from "@/modules/storefront/catalogue";

/**
 * A photograph with its name over a dark wash. On hover or keyboard focus the wash turns
 * Peacock and a short description with links appears; on touch and in the page's text
 * they are always there. Used for weaves, fabrics and categories.
 */
export function Tile({
  href,
  name,
  meta,
  image,
  description,
  links = [],
  sizes,
}: {
  href: string;
  name: string;
  meta: string;
  image: Picture | null;
  description?: string | null;
  links?: { label: string; href: string }[];
  sizes: string;
}) {
  const hasMore = Boolean(description) || links.length > 0;
  return (
    <li className="group relative h-[clamp(14.6875rem,21vw,20.9375rem)] overflow-hidden bg-tobacco text-ivory">
      {image ? (
        <Image src={image.url} srcSet={image.srcSet} alt={image.alt} fill sizes={sizes} className="object-cover transition-transform duration-[600ms] group-hover:scale-105" />
      ) : null}
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-transparent from-25% to-tobacco/90" />
      <div aria-hidden="true" className="absolute inset-0 bg-peacock/75 opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100" />
      <div className="absolute inset-0 flex flex-col items-start justify-end p-6">
        <Link href={href} className="text-left text-ivory no-underline hover:text-ivory">
          <h3 className="font-serif text-[clamp(1.4375rem,2vw,2rem)] font-semibold leading-[1.08] tracking-[-0.02em]">
            {name}
            <span aria-hidden="true"> ↗</span>
          </h3>
          <span className="text-[13px] tracking-[0.04em]">{meta}</span>
        </Link>
        {hasMore ? (
          <div className="grid gap-2 overflow-hidden text-[15px] transition-[max-height,opacity,margin] duration-200 max-lg:mt-2.5 max-lg:max-h-none lg:max-h-0 lg:opacity-0 lg:group-focus-within:mt-2.5 lg:group-focus-within:max-h-40 lg:group-focus-within:opacity-100 lg:group-hover:mt-2.5 lg:group-hover:max-h-40 lg:group-hover:opacity-100">
            {description ? <p className="text-ivory">{description}</p> : null}
            {links.length > 0 ? (
              <p className="flex gap-4">
                {links.map((l) => (
                  <Link key={l.href + l.label} href={l.href} className="border-b border-current py-1 text-sm font-semibold text-ivory no-underline hover:text-parchment">
                    {l.label}
                    <span className="sr-only"> {name}</span>
                  </Link>
                ))}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

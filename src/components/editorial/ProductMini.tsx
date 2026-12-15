import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import type { ProductCard } from "@/modules/storefront/catalogue";

/** The piece a story or craft points to: its photograph, origin, name and price, with a way into the product page. */
export function ProductMini({ product, action }: { product: ProductCard; action: string }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-5 rounded-panel bg-parchment p-4 sm:grid-cols-[10rem_1fr] sm:p-6" data-surface="parchment">
      <Link href={product.href} tabIndex={-1} aria-hidden="true" className="relative block aspect-[4/5] overflow-hidden rounded-control bg-sage">
        {product.image ? <Image src={product.image.url} srcSet={product.image.srcSet} alt="" fill sizes="160px" className="object-cover" /> : null}
      </Link>
      <div className="flex flex-col items-start gap-2">
        <p className="type-label font-semibold uppercase tracking-widest text-madder">{[product.weave, product.state].filter(Boolean).join(" · ")}</p>
        <h3 className="type-section text-peacock">{product.name}</h3>
        <p className="type-price text-ink">{product.price}</p>
        <ButtonLink href={product.href}>{action}</ButtonLink>
      </div>
    </div>
  );
}

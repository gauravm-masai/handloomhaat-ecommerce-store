import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { HeartButton } from "@/components/wishlist/HeartButton";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ProductCard as Card } from "@/modules/storefront/catalogue";

/** Portrait 4:5 card. The second photo shows on hover; the name, origin, maker and price are always visible. */
type Props = {
  product: Card;
  fromLabel: string;
  /** A control laid over the picture, such as Quick view. */
  action?: ReactNode;
};

export function ProductCard({ product, fromLabel, action }: Props) {
  return (
    <article className="group flex flex-col gap-3">
      <div className="relative">
        <Link href={product.href} className="block no-underline" aria-label={product.name}>
          <div className="relative aspect-[4/5] overflow-hidden rounded-panel bg-sage">
            {product.image ? (
              <Image
                src={product.image.url} srcSet={product.image.srcSet}
                alt={product.image.alt}
                fill
                sizes="(min-width: 1280px) 22vw, (min-width: 640px) 30vw, 46vw"
                className="object-cover"
              />
            ) : null}
            {product.hoverImage ? (
              <Image
                src={product.hoverImage.url} srcSet={product.hoverImage.srcSet}
                alt=""
                fill
                sizes="(min-width: 1280px) 22vw, (min-width: 640px) 30vw, 46vw"
                className="object-cover opacity-0 transition-opacity duration-150 group-hover:opacity-100"
              />
            ) : null}
          </div>
        </Link>
        <HeartButton product={{ id: product.id, name: product.name }} returnTo={product.href} className="absolute right-2 top-2" />
        {action}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="type-body font-semibold">
          <Link href={product.href} className="text-ink no-underline hover:underline">
            {product.name}
          </Link>
        </h3>
        <p className="type-label text-muted">
          {[product.weave, product.state].filter(Boolean).join(" · ")}
          {product.maker ? (
            <>
              {" · "}
              <Link href={product.maker.href} className="text-muted underline">
                {product.maker.name}
              </Link>
            </>
          ) : null}
        </p>
        <p className="type-body font-semibold text-ink">
          {product.priceFrom ? `${fromLabel} ` : ""}
          {product.price}
        </p>
      </div>
    </article>
  );
}

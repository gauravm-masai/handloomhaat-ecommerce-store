import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { HeartButton } from "@/components/wishlist/HeartButton";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ProductCard as Card } from "@/modules/storefront/catalogue";

/** Portrait 4:5 card. The second photo shows on hover; the name, origin, maker and price are always visible. */
type Props = {
  product: Card & { fabric?: string | null; rating?: { average: number; count: number } | null };
  fromLabel: string;
  /** A control laid over the picture, such as Quick view. */
  action?: ReactNode;
  /** Words for the star rating, with {average} and {count}. Only listings show it. */
  ratingLabel?: string;
  /** "home" follows the homepage wireframe: square picture, serif name, small origin line. */
  variant?: "default" | "home";
};

export function ProductCard({ product, fromLabel, action, ratingLabel, variant = "default" }: Props) {
  const home = variant === "home";
  return (
    <article className={home ? "group flex h-full flex-col" : "group flex h-full flex-col gap-3"}>
      <div className={home ? "relative mb-3" : "relative"}>
        <Link href={product.href} className="block no-underline" aria-label={product.name}>
          <div className={home ? "relative aspect-[4/5] overflow-hidden bg-sage" : "relative aspect-[4/5] overflow-hidden rounded-panel bg-sage"}>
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
        <HeartButton product={{ id: product.id, name: product.name }} returnTo={product.href} className={home ? "absolute right-3 top-3 size-[38px]" : "absolute right-2 top-2"} />
        {action}
      </div>
      <div className={home ? "flex flex-1 flex-col" : "flex flex-1 flex-col gap-1"}>
        <h3 className={home ? "font-serif text-[21px] font-semibold leading-snug text-tobacco" : "type-body font-semibold"}>
          <Link href={product.href} className={home ? "text-tobacco no-underline hover:text-madder" : "text-ink no-underline hover:underline"}>
            {product.name}
          </Link>
        </h3>
        <p className={home ? "my-[5px] text-[13px] text-taupe" : "type-label text-muted"}>
          {[product.weave, product.state, product.fabric].filter(Boolean).join(" · ")}
          {product.maker ? (
            <>
              {" · "}
              <Link href={product.maker.href} className="text-muted underline">
                {product.maker.name}
              </Link>
            </>
          ) : null}
        </p>
        <p className={home ? "mt-auto text-[15px] font-semibold text-peacock" : "type-body mt-auto font-semibold text-ink"}>
          {product.priceFrom ? `${fromLabel} ` : ""}
          {product.price}
        </p>
        {/* The line keeps its height without a rating, so prices line up across a row. */}
        {ratingLabel ? (
          <p className="type-label min-h-5 text-muted">
            {product.rating ? ratingLabel
                  .replace("{average}", product.rating.average.toFixed(1))
                  .replace("{count}", String(product.rating.count))
                  // One review reads "1 review", not "1 reviews".
                  .replace(/(\b1 )reviews\b/, "$1review") : ""}
          </p>
        ) : null}
      </div>
    </article>
  );
}

import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { ProductCard } from "@/components/ui/ProductCard";
import type { ListingCard } from "@/modules/storefront/listing";
import { QuickView, type QuickViewCopy } from "./QuickView";

type GridCopy = {
  results: string;
  from: string;
  quick: QuickViewCopy;
  more: string;
  status: string;
  /** Contains {average} and {count}. */
  rating: string;
};

/** The cards, then a "Show more" link that adds the next page to the same address. */
export function ProductGrid({ cards, copy, moreHref }: { cards: ListingCard[]; copy: GridCopy; moreHref: string | null }) {
  return (
    <>
      <h2 className="sr-only">{copy.results}</h2>
      <ul aria-label={copy.results} className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3 lg:gap-x-6">
        {cards.map((card) => (
          <li key={card.id}>
            <ProductCard product={card} fromLabel={copy.from} ratingLabel={copy.rating} action={<QuickView card={card} copy={copy.quick} />} />
          </li>
        ))}
      </ul>
      <div className="mt-10 flex flex-col items-center gap-3">
        <p className="type-label text-muted" aria-live="polite">
          {copy.status}
        </p>
        {moreHref ? (
          <Link href={moreHref} scroll={false} className={buttonClasses("secondary", "no-underline")}>
            {copy.more}
          </Link>
        ) : null}
      </div>
    </>
  );
}

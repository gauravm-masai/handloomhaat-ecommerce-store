import Link from "next/link";
import type { ReviewsPage } from "@/modules/reviews/service";
import { CustomersSay, ReviewItem } from "./ReviewList";
import { Stars } from "./Stars";

type Strings = { text: (key: string, values?: Record<string, string | number>) => string };

/** The reviews disclosure on a product page: the average, the AI summary when there is one, the newest three, and the way to all of them. */
export function PdpReviews({ page, s }: { page: ReviewsPage; s: Strings }) {
  const { aggregate: agg } = page;
  if (agg.count === 0) return <p className="type-body">{s.text("pdp.reviews.none")}</p>;
  return (
    <div id="reviews" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Stars value={agg.average} label={s.text("reviews.average", { average: agg.average.toFixed(1) })} />
        <p className="type-body">{s.text("pdp.rating", { average: agg.average.toFixed(1), n: agg.count })}</p>
      </div>
      {page.summary ? <CustomersSay summary={page.summary} s={s} /> : null}
      <ul>
        {page.reviews.slice(0, 3).map((r) => (
          <ReviewItem key={r.id} review={r} s={s} />
        ))}
      </ul>
      <Link href={`/products/${page.product.slug}/reviews`} className="type-body inline-flex min-h-11 items-center self-start text-peacock underline underline-offset-4">
        {s.text("reviews.readAll", { n: agg.count })}
      </Link>
    </div>
  );
}

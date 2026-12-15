import type { ReviewView } from "@/modules/reviews/service";
import { formatDayShort } from "@/lib/dates";
import { ReviewPhotos } from "./ReviewPhotos";
import { Stars } from "./Stars";

type Strings = { text: (key: string, values?: Record<string, string | number>) => string };

/** One review: who, how many stars, that it is a verified purchase, the words, and any photos. Never shows seeded text as customer opinion. */
export function ReviewItem({ review, s }: { review: ReviewView; s: Strings }) {
  return (
    <li className="border-t border-gold py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="type-body font-semibold">{review.author || s.text("reviews.former")}</p>
        <Stars value={review.rating} label={s.text("reviews.stars", { n: review.rating })} />
      </div>
      <p className="type-label text-peacock">
        {s.text("reviews.verified")} · <span className="text-muted">{formatDayShort(review.createdAt)}</span>
      </p>
      <p className="type-body mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{review.body}</p>
      <ReviewPhotos
        photos={review.photos}
        body={review.body}
        copy={{ open: s.text("reviews.photo.open"), title: s.text("reviews.photo.title"), close: s.text("reviews.photo.close"), alt: s.text("reviews.photo.alt") }}
      />
    </li>
  );
}

/** "Customers say": two or three sentences and a few tags, always labelled as AI-generated. */
export function CustomersSay({ summary, s }: { summary: { body: string; tags: string[] }; s: Strings }) {
  return (
    <section aria-labelledby="customers-say" className="rounded-panel bg-sage p-5">
      <h2 id="customers-say" className="type-section text-peacock">
        {s.text("reviews.say.title")}
      </h2>
      <p className="type-body mt-2">{summary.body}</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {summary.tags.map((tag) => (
          <li key={tag} className="type-label rounded-control border border-peacock px-3 py-1 text-peacock">
            {tag}
          </li>
        ))}
      </ul>
      <p className="type-label mt-3 text-muted">{s.text("reviews.say.label")}</p>
    </section>
  );
}

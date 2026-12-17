import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import type { ReactNode } from "react";
import { Stars } from "@/components/reviews/Stars";
import { ReviewsJump } from "./ReviewsJump";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { ProductCard } from "@/components/ui/ProductCard";
import type { ProductCard as Card } from "@/modules/storefront/catalogue";
import type { ProductDetail } from "@/modules/storefront/product";

/** The label, the one h1, who made it and, when real reviews exist, their average. */
export function ProductHeading({
  product,
  copy,
}: {
  product: Pick<ProductDetail, "weave" | "state" | "name" | "fabric" | "maker" | "rating">;
  copy: { by: string; stars: string; count: string; jump: string };
}) {
  return (
    <header className="flex flex-col gap-2">
      <p className="type-label font-semibold uppercase tracking-widest text-madder">{[product.weave, product.state].filter(Boolean).join(" · ")}</p>
      <h1 className="type-page-title text-peacock">{product.name}</h1>
      <p className="type-body text-ink">
        {product.fabric}
        {product.maker ? (
          <>
            {product.fabric ? " · " : ""}
            {copy.by}{" "}
            <a href="#maker" className="font-medium text-peacock underline underline-offset-4">
              {product.maker.name}
            </a>
          </>
        ) : null}
      </p>
      {product.rating ? (
        <p className="type-body">
          <ReviewsJump label={`${copy.stars}. ${copy.count}. ${copy.jump}`}>
            <Stars value={product.rating.average} label="" className="text-madder" />
            <span className="font-semibold">{product.rating.average.toFixed(1)}</span>
            <span className="text-peacock underline underline-offset-4">({copy.count})</span>
          </ReviewsJump>
        </p>
      ) : null}
    </header>
  );
}

function Disclosure({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <details id={id} className="scroll-mt-24 border-b border-sage">
      <summary className="type-body min-h-11 cursor-pointer list-none py-3 font-semibold text-peacock [&::-webkit-details-marker]:hidden">{title}</summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();
const same = (a: string | null | undefined, b: string | null | undefined) => norm(a) !== "" && norm(a) === norm(b);

function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  const present = rows.filter((r): r is [string, string] => Boolean(r[1]));
  if (present.length === 0) return null;
  return (
    <dl className="type-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
      {present.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="font-semibold">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Craft passport, details and care, delivery and returns, and reviews: one disclosure each, closed until opened. */
export function ProductInfo({
  product,
  t,
  reviews,
  hasCustom,
  story,
}: {
  product: ProductDetail;
  t: (key: string) => string;
  /** The reviews section, built on the server from the same data as the full reviews page. */
  reviews: ReactNode;
  hasCustom: boolean;
  /** The saved AI weave story for this weave and state, with its heading and label. Null when there is none. */
  story?: { heading: string; body: string; label: string } | null;
}) {
  const origin = [product.state, product.region].filter(Boolean).join(", ");
  return (
    <div className="mt-2 border-t border-gold">
      {story ? (
        <section aria-labelledby="weave-story" className="border-b border-sage py-4">
          <h2 id="weave-story" className="type-body font-semibold text-peacock">
            {story.heading}
          </h2>
          <p className="type-body mt-2">{story.body}</p>
          <p className="type-label mt-2 text-muted">{story.label}</p>
        </section>
      ) : null}
      <Disclosure title={t("passport.heading")}>
        <Facts
          rows={[
            [t("passport.product"), product.code],
            [t("passport.origin"), origin],
            [t("passport.weaver"), product.maker?.name],
            [t("passport.craft"), product.craft],
            [t("passport.weave"), product.weave],
            [t("passport.technique"), product.technique],
            [t("passport.materials"), product.materials],
            [t("passport.process"), product.process],
            [t("passport.dimensions"), product.dimensions],
            [t("passport.care"), product.care],
          ]}
        />
        <p className="type-label mt-3 text-muted">{t("passport.note")}</p>
      </Disclosure>
      <Disclosure title={t("details.heading")}>
        <Facts
          rows={[
            [t("details.specifications"), product.specifications],
            [t("details.occasion"), product.occasion],
            [t("details.fabric"), product.fabric],
            [t("details.neckline"), product.neckline],
            [t("details.sleeves"), product.sleeveStyle],
            [t("details.back"), product.backStyle],
            [t("details.lining"), product.lining],
            [t("details.closure"), product.closure],
            // Materials repeat the fabric word for word on some pieces; it is then said once.
            [t("passport.materials"), same(product.materials, product.fabric) ? null : product.materials],
            [t("passport.care"), product.care],
          ]}
        />
      </Disclosure>
      <Disclosure title={t("terms.heading")}>
        <ul className="type-body flex list-disc flex-col gap-2 pl-5">
          <li>{t("terms.delivery")}</li>
          <li>{t("terms.returns")}</li>
          {hasCustom ? <li>{t("terms.custom")}</li> : null}
        </ul>
      </Disclosure>
      <Disclosure id="pdp-reviews" title={t("reviews.heading")}>{reviews}</Disclosure>
    </div>
  );
}

/** The maker's photograph and story beside each other on a Sage panel. */
export function MakerPanel({ maker, copy }: { maker: NonNullable<ProductDetail["maker"]>; copy: { label: string; explore: string } }) {
  return (
    <section id="maker" aria-labelledby="maker-name" className="scroll-mt-24 bg-sage" data-surface="sage">
      <Container className="grid gap-6 py-10 md:grid-cols-2 md:items-center lg:py-14">
        {maker.study ? (
          <div className="relative aspect-[4/3] overflow-hidden rounded-panel bg-parchment">
            <Image src={maker.study.url} srcSet={maker.study.srcSet} alt={maker.study.alt} fill sizes="(min-width: 768px) 45vw, 94vw" className="object-cover" />
          </div>
        ) : null}
        <div className="flex flex-col items-start gap-3">
          <p className="type-label font-semibold uppercase tracking-widest text-madder">
            {copy.label} · {maker.location}
          </p>
          <h2 id="maker-name" className="type-section text-peacock">
            <Link href={maker.href} className="text-peacock underline-offset-4 hover:underline">
              {maker.name}
            </Link>
          </h2>
          <p className="type-body measure text-ink">{maker.story}</p>
          <ButtonLink href={maker.shopHref} variant="secondary">
            {copy.explore}
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}

export function Related({ cards, heading, from }: { cards: Card[]; heading: string; from: string }) {
  if (cards.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="related" className="py-12 lg:py-16">
      <h2 id="related" className="type-section mb-6 text-peacock">
        {heading}
      </h2>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
        {cards.map((card) => (
          <li key={card.id}>
            <ProductCard product={card} fromLabel={from} />
          </li>
        ))}
      </ul>
    </Container>
  );
}


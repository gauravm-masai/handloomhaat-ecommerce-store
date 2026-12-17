import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { ProductCard } from "@/components/ui/ProductCard";
import { cn } from "@/lib/cn";
import type { ProductCard as Card } from "@/modules/storefront/catalogue";
import type { WeaverProfile } from "@/modules/storefront/weaver";
import { MakerCard, MakerPlaceholder } from "./DirectorySections";
import { ViewerButton } from "./PortfolioViewer";

/** The hero: the weaver's first picture (about 53%) beside their name, place, story and techniques. */
export function WeaverHero({
  weaver,
  copy,
}: {
  weaver: WeaverProfile;
  copy: { label: string; skills: string; shop: string; portfolio: string; noPicture: string };
}) {
  return (
    <div className="bg-sage" data-surface="sage">
      <div className="mx-auto grid max-w-page lg:grid-cols-[53%_47%]">
        {weaver.hero ? (
          <div className="relative aspect-[3/2] lg:aspect-auto lg:min-h-[28rem]">
            <Image src={weaver.hero.url} srcSet={weaver.hero.srcSet} alt={weaver.hero.alt} fill priority sizes="(min-width: 1024px) 53vw, 100vw" className="object-cover object-[50%_40%]" />
          </div>
        ) : (
          <div className="relative aspect-[3/2] lg:aspect-auto lg:min-h-[28rem]">
            <MakerPlaceholder name={weaver.name} caption={copy.noPicture} large />
          </div>
        )}
        <div className="flex flex-col justify-center gap-3 px-4 py-8 sm:px-8 lg:px-12 lg:py-12">
          <p className="type-label font-semibold uppercase tracking-widest text-madder">
            {copy.label} / {weaver.state}
          </p>
          <h1 className="type-page-title text-peacock">{weaver.name}</h1>
          <p className="type-section text-ink">
            {weaver.location}, {weaver.state}
          </p>
          <p className="type-body measure text-ink">{weaver.story}</p>
          {weaver.specialities.length > 0 ? (
            <div className="mt-2 border-t border-field-border pt-4">
              <p className="type-label font-semibold uppercase tracking-widest text-madder">{copy.skills}</p>
              <p className="type-section mt-1 text-ink">{weaver.specialities.join(" · ")}</p>
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
            {weaver.products.length > 0 ? (
              <Link href="#pieces" className={buttonClasses("primary", "no-underline")}>
                {copy.shop}
              </Link>
            ) : null}
            {weaver.portfolio.length + weaver.catalogueViews.length > 0 ? (
              <Link href="#work" className="type-body font-semibold text-peacock underline underline-offset-4">
                {copy.portfolio}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

type PiecesCopy = { label: string; heading: string; count: string; none: string; from: string; view: string; alternativesHeading: string; browseAll: string };

/** Their published pieces. One or two get roomy cards; more get the shop's grid. */
export function WeaverPieces({ weaver, copy }: { weaver: WeaverProfile; copy: PiecesCopy }) {
  const n = weaver.products.length;
  return (
    <Container as="section" id="pieces" aria-labelledby="weaver-pieces" className="scroll-mt-6 py-10 lg:py-14">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="type-label font-semibold uppercase tracking-widest text-madder">{copy.label}</p>
          <h2 id="weaver-pieces" className="type-section mt-1 text-peacock">
            {copy.heading}
          </h2>
        </div>
        {n > 0 ? <p className="type-label text-muted">{copy.count}</p> : null}
      </div>
      {n === 0 ? (
        <>
          <p className="type-body measure rounded-panel bg-sage p-6" role="status">
            {copy.none}
          </p>
          {weaver.alternatives.length > 0 ? (
            <section aria-labelledby="weaver-alternatives" className="mt-8">
              <h3 id="weaver-alternatives" className="type-section text-peacock">
                {copy.alternativesHeading}
              </h3>
              <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
                {weaver.alternatives.map((card) => (
                  <li key={card.id}>
                    <ProductCard product={card} fromLabel={copy.from} />
                  </li>
                ))}
              </ul>
              <Link href="/products" className="type-body mt-4 inline-flex min-h-11 items-center font-semibold text-peacock underline underline-offset-4">
                {copy.browseAll}
              </Link>
            </section>
          ) : null}
        </>
      ) : n <= 2 ? (
        <ul className={cn("grid gap-7", n === 2 && "md:grid-cols-2", n === 1 && "max-w-3xl")}>
          {weaver.products.map((card) => (
            <li key={card.id}>
              <WidePiece card={card} view={copy.view} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
          {weaver.products.map((card) => (
            <li key={card.id}>
              <ProductCard product={card} fromLabel={copy.from} />
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}

function WidePiece({ card, view }: { card: Card; view: string }) {
  return (
    <Link href={card.href} className="grid items-center gap-4 text-ink no-underline sm:grid-cols-[48%_1fr] sm:gap-6">
      <div className="relative aspect-[4/5] overflow-hidden rounded-panel bg-sage">
        {card.image ? <Image src={card.image.url} srcSet={card.image.srcSet} alt={card.image.alt} fill sizes="(min-width: 768px) 24vw, 94vw" className="object-cover" /> : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="type-label font-semibold uppercase tracking-widest text-madder">{[card.weave, card.state].filter(Boolean).join(" · ")}</p>
        <h3 className="type-section text-peacock">{card.name}</h3>
        <p className="type-price">{card.price}</p>
        <span className="type-body mt-2 font-semibold text-peacock underline underline-offset-4">{view}</span>
      </div>
    </Link>
  );
}

/** Craft notes for one displayed piece, beside the weaver's first picture. Left out when there is nothing to say. */
export function WeaverCraft({
  weaver,
  copy,
}: {
  weaver: WeaverProfile;
  copy: { label: string; explore: string; enlarge: string; enlargeLabel: string };
}) {
  const craft = weaver.craft;
  if (!craft) return null;
  const picture = weaver.portfolio[0];
  return (
    <section aria-labelledby="weaver-craft" className="bg-parchment" data-surface="parchment">
      <div className={cn("mx-auto grid max-w-page", picture && "lg:grid-cols-[1fr_1.2fr]")}>
        {picture ? (
          <ViewerButton index={0} label={copy.enlargeLabel} className="relative block aspect-[5/4] w-full lg:aspect-auto lg:min-h-80">
            <Image src={picture.url} srcSet={picture.srcSet} alt={picture.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            <span className="type-label absolute bottom-4 right-4 rounded-control bg-ivory px-3 py-2 text-peacock">{copy.enlarge}</span>
          </ViewerButton>
        ) : null}
        <div className="flex flex-col justify-center gap-3 px-4 py-8 sm:px-8 lg:px-12 lg:py-10">
          <p className="type-label font-semibold uppercase tracking-widest text-madder">
            {[copy.label, craft.weave].filter(Boolean).join(" / ")}
          </p>
          {craft.technique ? (
            <h2 id="weaver-craft" className="type-section text-peacock">
              {craft.technique}
            </h2>
          ) : null}
          {craft.process ? <p className="type-body measure">{craft.process}</p> : null}
          {craft.materials ? <p className="type-label text-muted">{craft.materials}</p> : null}
          <Link href={craft.productHref} className="type-body self-start font-semibold text-peacock underline underline-offset-4">
            {copy.explore}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** The artist's pictures, then catalogue views labelled as such. Each opens the viewer. */
export function WeaverWork({
  weaver,
  catalogueTitle,
  copy,
}: {
  weaver: WeaverProfile;
  catalogueTitle: (name: string) => string;
  copy: { label: string; heading: string; hint: string; open: string; credit: string };
}) {
  const slides = [...weaver.portfolio, ...weaver.catalogueViews];
  if (slides.length === 0) return null;
  return (
    <Container as="section" id="work" aria-labelledby="weaver-work" className="scroll-mt-6 py-10 lg:py-14">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="type-label font-semibold uppercase tracking-widest text-madder">{copy.label}</p>
          <h2 id="weaver-work" className="type-section mt-1 text-peacock">
            {copy.heading}
          </h2>
        </div>
        <p className="type-label text-muted">{copy.hint}</p>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 lg:grid-cols-3 lg:gap-x-6">
        {slides.map((slide, i) => {
          const title = slide.kind === "catalogue" ? catalogueTitle(slide.productName ?? slide.title) : slide.title;
          return (
            <li key={`${slide.kind}-${slide.url}`} className={cn(i === 0 && "col-span-2 lg:col-span-1")}>
              <ViewerButton index={i} label={copy.open.replace("{title}", title)} className="group flex w-full flex-col gap-2">
                <span className="relative block aspect-[4/3] overflow-hidden rounded-panel bg-sage">
                  <Image src={slide.url} srcSet={slide.srcSet} alt={slide.alt} fill sizes="(min-width: 1024px) 30vw, 46vw" className="object-cover" />
                </span>
                <span className="type-label text-ink group-hover:underline">{title}</span>
              </ViewerButton>
            </li>
          );
        })}
      </ul>
      <p className="type-label mt-4 text-muted">{copy.credit}</p>
    </Container>
  );
}

/** Four other makers, the same state first. Left out when there are none. */
export function MoreWeavers({
  weaver,
  pieces,
  noPicture,
  copy,
}: {
  weaver: WeaverProfile;
  pieces: (n: number) => string;
  noPicture: string;
  copy: { heading: string; all: { label: string; href: string } };
}) {
  if (weaver.others.length === 0) return null;
  return (
    <Container as="section" aria-labelledby="weaver-more" className="py-10 lg:py-14">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h2 id="weaver-more" className="type-section text-peacock">
          {copy.heading}
        </h2>
        <Link href={copy.all.href} className="type-body font-semibold text-peacock underline underline-offset-4">
          {copy.all.label}
        </Link>
      </div>
      <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {weaver.others.map((m) => (
          <li key={m.id}>
            <MakerCard maker={m} level={3} list={false} pieces={pieces(m.count)} noPicture={noPicture} />
          </li>
        ))}
      </ul>
    </Container>
  );
}

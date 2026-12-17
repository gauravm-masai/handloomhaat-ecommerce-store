import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { cn } from "@/lib/cn";
import type { Directory, DirectoryEntry } from "@/modules/storefront/directory";

type Count = { value: number; label: string };

/** The Parchment introduction: 52% words and totals, 48% the featured maker. Text only when there is no feature. */
export function DirectoryIntro({
  copy,
  counts,
  feature,
}: {
  copy: { label: string; title: string; body: string; featured: string };
  counts: Count[];
  feature: Directory["feature"];
}) {
  return (
    <div className="bg-parchment" data-surface="parchment">
      <div className="mx-auto grid max-w-page lg:grid-cols-[52%_48%]">
        <div className="flex flex-col justify-center gap-3 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <p className="type-label font-semibold uppercase tracking-widest text-madder">{copy.label}</p>
          <h1 className="type-page-title text-peacock">{copy.title}</h1>
          <p className="type-body measure text-ink">{copy.body}</p>
          <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
            {counts.map((c, i) => (
              <div key={c.label} className={cn("flex items-baseline gap-1.5", i > 0 && "border-l border-field-border pl-4")}>
                <dt className="sr-only">{c.label}</dt>
                <dd className="type-body">
                  <b className="type-section text-peacock">{c.value}</b> <span className="type-label text-muted">{c.label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {feature ? (
          <Link
            href={feature.href}
            aria-label={copy.featured}
            className="group relative isolate flex min-h-64 items-end overflow-hidden p-6 text-ivory no-underline lg:min-h-80"
          >
            <Image src={feature.image.url} srcSet={feature.image.srcSet} alt={feature.image.alt} fill priority sizes="(min-width: 1024px) 48vw, 100vw" className="-z-20 object-cover object-[50%_35%]" />
            <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink/90 to-transparent to-45%" />
            <span className="flex flex-col">
              <span className="type-section">{feature.name}</span>
              <span className="type-label">{[feature.weave, feature.location].filter(Boolean).join(" · ")}</span>
            </span>
          </Link>
        ) : null}
      </div>
    </div>
  );
}

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** The same branded stand-in for every maker without a photograph: their initials on the sage ground, with a quiet caption. */
export function MakerPlaceholder({ name, caption, large = false }: { name: string; caption: string; large?: boolean }) {
  return (
    <div role="img" aria-label={`${name}. ${caption}`} className="absolute inset-0 flex flex-col items-center justify-center gap-1 border border-field-border bg-sage text-center">
      <span aria-hidden className={cn("font-serif text-peacock", large ? "text-7xl" : "text-4xl")}>{initialsOf(name)}</span>
      <span aria-hidden className="type-label text-muted">{caption}</span>
    </div>
  );
}

/** One link per maker: a picture, where they are, who they are, what they weave and how many pieces. */
export function MakerCard({ maker, list, pieces, noPicture, level = 2 }: { maker: DirectoryEntry; list: boolean; pieces: string; noPicture: string; level?: 2 | 3 }) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <Link
      href={maker.href}
      className={cn(
        "group block border-b border-field-border pb-4 text-ink no-underline",
        list && "grid grid-cols-[6.5rem_1fr] items-center gap-x-4 sm:grid-cols-[9rem_1fr_auto] sm:gap-x-6",
      )}
    >
      <div className={cn("relative overflow-hidden rounded-panel bg-sage", list ? "aspect-square sm:aspect-[4/3]" : "aspect-[4/3]")}>
        {maker.image ? (
          <Image
            src={maker.image.url} srcSet={maker.image.srcSet}
            alt={maker.image.alt}
            fill
            sizes={list ? "9rem" : "(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 94vw"}
            className="object-cover"
          />
        ) : (
          <MakerPlaceholder name={maker.name} caption={noPicture} />
        )}
      </div>
      <div className={cn("flex flex-col gap-1", !list && "mt-3")}>
        <p className="type-label font-semibold uppercase tracking-widest text-madder">
          {maker.location} · {maker.state}
        </p>
        <Heading className="type-section text-peacock group-hover:underline group-focus-visible:underline">{maker.name}</Heading>
        {maker.specialities.length > 0 ? <p className="type-label text-muted">{maker.specialities.join(" · ")}</p> : null}
      </div>
      <p className={cn("type-label font-semibold text-peacock", list ? "col-span-2 mt-2 sm:col-span-1 sm:mt-0" : "mt-2")}>{pieces}</p>
    </Link>
  );
}

export function MakerList({ makers, list, label, pieces, noPicture }: { makers: DirectoryEntry[]; list: boolean; label: string; pieces: (n: number) => string; noPicture: string }) {
  return (
    <ul aria-label={label} className={cn(list ? "flex flex-col gap-4" : "grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3")}>
      {makers.map((m) => (
        <li key={m.id}>
          <MakerCard maker={m} list={list} pieces={pieces(m.count)} noPicture={noPicture} />
        </li>
      ))}
    </ul>
  );
}

/** Placeholders with the final shape, so nothing jumps when the makers arrive. */
export function DirectorySkeleton({ label }: { label: string }) {
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {label}
      </p>
      <div className="mb-6 h-56 animate-pulse rounded-panel bg-parchment" />
      <ul className="grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} aria-hidden="true">
            <div className="aspect-[4/3] animate-pulse rounded-panel bg-sage" />
            <div className="mt-3 h-4 w-1/2 animate-pulse rounded-control bg-sage" />
            <div className="mt-2 h-6 w-3/4 animate-pulse rounded-control bg-sage" />
          </li>
        ))}
      </ul>
    </Container>
  );
}

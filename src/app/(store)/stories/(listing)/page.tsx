import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Eyebrow, Hero } from "@/components/editorial/Hero";
import { StoryCard } from "@/components/editorial/StoryCard";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { cn } from "@/lib/cn";
import { pluralise } from "@/lib/plural";
import { getStrings } from "@/modules/content/strings";
import { getStories } from "@/modules/editorial/queries";
import { parseStoryKind, STORY_KINDS } from "@/modules/editorial/rules";

// Read on every request: a published, paused or withdrawn story shows on the next load.
export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("stories.meta.title"), description: s.text("stories.meta.description") };
}

export default async function StoriesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const kind = parseStoryKind(await searchParams);
  const [s, { featured, stories, kinds }] = await Promise.all([getStrings(), getStories(kind)]);
  const heritage = s.link("stories.list.heritage");
  const kindLabel = (k: (typeof STORY_KINDS)[number]) => s.text(`stories.kind.${k}`);
  // A type with no published story gets no filter (the one being viewed stays, so it can be left). One type alone needs no filter.
  const offered = STORY_KINDS.filter((k) => kinds.includes(k) || k === kind);
  const filters = [{ key: "all", label: s.text("stories.filter.all"), href: "/stories", on: kind === null }, ...offered.map((k) => ({ key: k, label: kindLabel(k), href: `/stories?kind=${k.toLowerCase()}`, on: kind === k }))];

  return (
    <>
      {featured ? (
        <Hero image={featured.image}>
          <Eyebrow>{[s.text("stories.featured.label"), featured.place].filter(Boolean).join(" · ")}</Eyebrow>
          <h1 className="type-page-title text-peacock">{featured.title}</h1>
          <p className="type-body measure">{featured.standfirst}</p>
          <ButtonLink href={featured.href} className="mt-2 self-start">
            {s.text("stories.featured.read")}
          </ButtonLink>
        </Hero>
      ) : null}
      <Container className="pb-16">
        <Breadcrumb label={s.text("listing.crumb.label")} items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("stories.crumb") }]} />
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          {featured ? <h2 className="type-section text-peacock">{s.text("stories.list.heading")}</h2> : <h1 className="type-page-title text-peacock">{s.text("stories.list.heading")}</h1>}
          <Link href={heritage.href} className="type-body font-semibold text-peacock underline underline-offset-4">
            {heritage.label}
          </Link>
        </div>
        {offered.length > 1 || kind ? <nav aria-label={s.text("stories.filter.label")} className="mb-6 flex flex-wrap gap-2">
          {filters.map((f) => (
            <Link
              key={f.key}
              href={f.href}
              aria-current={f.on ? "page" : undefined}
              className={cn("type-body inline-flex min-h-11 items-center rounded-control border border-peacock px-4 font-semibold no-underline", f.on ? "bg-peacock text-ivory" : "text-peacock hover:bg-sage")}
            >
              {f.label}
            </Link>
          ))}
        </nav> : null}
        <p aria-live="polite" className="sr-only">
          {pluralise({ one: s.text("stories.count.one"), other: s.text("stories.count.other") }, stories.length)}
        </p>
        {stories.length > 0 ? (
          <ul className="grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((story) => (
              <li key={story.slug}>
                <StoryCard story={story} kind={kindLabel(story.kind)} read={s.text("stories.card.read")} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-panel bg-sage p-6 sm:p-8" role="status">
            <h2 className="type-section text-peacock">{s.text("stories.empty.heading")}</h2>
            <p className="type-body measure">{s.text("stories.empty.body")}</p>
            <Link href={s.link("stories.empty.reset").href} className="type-body font-semibold text-peacock underline underline-offset-4">
              {s.text("stories.empty.reset")}
            </Link>
          </div>
        )}
      </Container>
    </>
  );
}

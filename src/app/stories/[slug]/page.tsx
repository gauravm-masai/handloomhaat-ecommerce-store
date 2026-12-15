import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Eyebrow, Hero } from "@/components/editorial/Hero";
import { ProductMini } from "@/components/editorial/ProductMini";
import { StoryCard } from "@/components/editorial/StoryCard";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";
import { getStory } from "@/modules/editorial/queries";

// Read on every request: a withdrawn story or changed attribution shows on the next load.
export const dynamic = "force-dynamic";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const story = await getStory((await params).slug);
  return story ? { title: story.title, description: story.standfirst } : {};
}

export default async function StoryPage({ params }: { params: Promise<Params> }) {
  const [story, s] = await Promise.all([getStory((await params).slug), getStrings()]);
  if (!story) notFound();
  const kind = (k: string) => s.text(`stories.kind.${k}`);
  const [first, second] = story.pair;
  const place = story.maker ? [story.maker.location, story.maker.state].join(", ") : story.place;

  return (
    <>
      <Container>
        <Breadcrumb
          label={s.text("listing.crumb.label")}
          items={[
            { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
            { label: s.text("stories.crumb"), href: s.link("stories.crumb").href },
            { label: kind(story.kind) },
          ]}
        />
      </Container>
      <Hero image={story.image} tone="sage">
        {place ? <Eyebrow>{place}</Eyebrow> : null}
        <h1 className="type-page-title text-peacock">{story.title}</h1>
        <p className="type-body measure">{story.standfirst}</p>
        {story.maker ? (
          <ButtonLink href={story.maker.href} variant="secondary" className="mt-2 self-start">
            {s.text("stories.detail.meet", { name: story.maker.name })}
          </ButtonLink>
        ) : null}
      </Hero>

      <Container as="article" className="py-10">
        <div className="mx-auto max-w-[47.5rem]">
          <h2 className="type-section text-peacock">{story.heading}</h2>
          <p className="mt-4 text-xl leading-8">{story.bodyOne}</p>
          {first || second ? (
            <figure className="my-8">
              <div className="grid grid-cols-2 gap-4">
                {[first, second].map((pic, i) => (
                  <div key={i} className="relative aspect-[4/5] overflow-hidden rounded-panel bg-sage">
                    {pic ? <Image src={pic.url} srcSet={pic.srcSet} alt={pic.alt} fill sizes="(min-width: 768px) 380px, 46vw" className="object-cover" /> : null}
                  </div>
                ))}
              </div>
              {story.caption ? <figcaption className="type-label mt-2 text-muted">{story.caption}</figcaption> : null}
            </figure>
          ) : null}
          <p className="text-xl leading-8">{story.bodyTwo}</p>

          {story.maker ? (
            <aside className="my-8 rounded-panel bg-parchment p-6" data-surface="parchment">
              <Eyebrow>{s.text("stories.detail.maker")}</Eyebrow>
              <h3 className="type-section mt-1 text-peacock">{story.maker.name}</h3>
              <p className="type-body mt-2">{story.maker.story}</p>
            </aside>
          ) : null}

          <p className="type-body flex flex-wrap gap-x-6 gap-y-2 font-semibold">
            {story.craft ? (
              <Link href={story.craft.href} className="text-peacock underline underline-offset-4">
                {s.text("stories.detail.craft", { weave: story.craft.name })}
              </Link>
            ) : null}
            {story.look ? (
              <Link href={story.look.href} className="text-peacock underline underline-offset-4">
                {s.text("stories.detail.look")}
              </Link>
            ) : null}
          </p>
        </div>

        {story.product ? (
          <section aria-labelledby="shop-story" className="mt-12">
            <h2 id="shop-story" className="type-section mb-5 text-peacock">
              {s.text("stories.detail.shop")}
            </h2>
            <ProductMini product={story.product} action={s.text("stories.detail.view")} />
          </section>
        ) : null}

        {story.related.length > 0 ? (
          <section aria-labelledby="keep-reading" className="mt-14">
            <h2 id="keep-reading" className="type-section mb-6 text-peacock">
              {s.text("stories.detail.related")}
            </h2>
            <ul className="grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {story.related.map((r) => (
                <li key={r.slug}>
                  <StoryCard story={r} kind={kind(r.kind)} read={s.text("stories.card.read")} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </Container>
    </>
  );
}

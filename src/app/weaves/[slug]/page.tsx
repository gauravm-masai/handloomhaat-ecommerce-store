import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Eyebrow, Hero } from "@/components/editorial/Hero";
import { ProductMini } from "@/components/editorial/ProductMini";
import { StoryCard } from "@/components/editorial/StoryCard";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { termHref } from "@/modules/content/links";
import { getStrings } from "@/modules/content/strings";
import { getCraft } from "@/modules/editorial/queries";

// Read on every request: a product, maker or state change shows on the next load.
export const dynamic = "force-dynamic";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const craft = await getCraft((await params).slug);
  return craft ? { title: craft.name, description: craft.description ?? craft.process ?? undefined } : {};
}

function Fact({ label, children }: { label: string; children: string | null }) {
  return children ? (
    <div>
      <dt className="type-label font-semibold uppercase tracking-widest text-madder">{label}</dt>
      <dd className="type-body mt-1">{children}</dd>
    </div>
  ) : null;
}

export default async function CraftPage({ params }: { params: Promise<Params> }) {
  const [craft, s] = await Promise.all([getCraft((await params).slug), getStrings()]);
  if (!craft) notFound();
  const heritage = s.link("heritage.crumb");
  const kind = (k: string) => s.text(`stories.kind.${k}`);

  return (
    <>
      <Container>
        <Breadcrumb
          label={s.text("listing.crumb.label")}
          items={[
            { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
            { label: heritage.label, href: heritage.href },
            { label: craft.name },
          ]}
        />
      </Container>
      <Hero image={craft.image}>
        <Eyebrow>{[craft.towns.slice(0, 2).join(", "), craft.states.join(", ")].filter(Boolean).join(" · ")}</Eyebrow>
        <h1 className="type-page-title text-peacock">{craft.name}</h1>
        {craft.techniques.length > 0 ? <p className="type-section text-ink">{craft.techniques.join(", ")}</p> : null}
        {craft.description ? <p className="type-body measure">{craft.description}</p> : null}
        {craft.stories[0] ? (
          <ButtonLink href={craft.stories[0].href} className="mt-2 self-start">
            {s.text("heritage.craft.stories")}
          </ButtonLink>
        ) : null}
      </Hero>

      <Container className="grid gap-10 py-10 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="how">
            <h2 id="how" className="type-section text-peacock">
              {s.text("heritage.craft.process")}
            </h2>
            {craft.process ? <p className="type-body mt-3">{craft.process}</p> : null}
            <dl className="mt-4 flex flex-col gap-4">
              <Fact label={s.text("heritage.craft.where")}>{[craft.towns.join(", "), craft.states.join(", ")].filter(Boolean).join(" · ")}</Fact>
              <Fact label={s.text("heritage.craft.fabric")}>{craft.fabrics.join(", ")}</Fact>
              <Fact label={s.text("heritage.craft.materials")}>{craft.materials}</Fact>
              <Fact label={s.text("heritage.craft.care")}>{craft.care}</Fact>
            </dl>
          </section>
          <section aria-labelledby="makers">
            <h2 id="makers" className="type-section text-peacock">
              {s.text("heritage.craft.makers")}
            </h2>
            <ul className="mt-4 flex flex-col gap-4">
              {craft.makerProfiles.map((m) => (
                <li key={m.href}>
                  <h3 className="type-body font-semibold">{m.name}</h3>
                  <p className="type-label text-muted">{m.location}</p>
                  <p className="type-body mt-1">{m.story}</p>
                  <Link href={m.href} className="type-body font-semibold text-peacock underline underline-offset-4">
                    {s.text("heritage.craft.profile")}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="flex flex-col gap-6">
          {craft.product ? (
            <section aria-labelledby="piece">
              <h2 id="piece" className="type-section mb-4 text-peacock">
                {s.text("heritage.craft.piece")}
              </h2>
              <ProductMini product={craft.product} action={s.text("heritage.craft.view")} />
            </section>
          ) : null}
          <ButtonLink href={termHref("WEAVE", craft.name)} variant="secondary" className="self-start">
            {s.text("heritage.craft.shop", { weave: craft.name })}
          </ButtonLink>
        </div>
      </Container>

      {craft.stories.length > 0 ? (
        <Container className="pb-14">
          <h2 className="type-section mb-6 text-peacock">{s.text("heritage.craft.stories")}</h2>
          <ul className="grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {craft.stories.map((st) => (
              <li key={st.slug}>
                <StoryCard story={st} kind={kind(st.kind)} read={s.text("stories.card.read")} />
              </li>
            ))}
          </ul>
        </Container>
      ) : null}
    </>
  );
}

import type { Metadata } from "next";
import { TryOnStudio } from "@/components/tryon/TryOnStudio";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { tryOnRemaining } from "@/modules/ai/quota";
import { getStrings } from "@/modules/content/strings";
import Link from "next/link";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { getPolicy } from "@/modules/pricing/policy";
import { eligibility, getTryOnItem, listAllTryOn, listChoices, viewerKey } from "@/modules/tryon/service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getStrings()).text("tryon.title") };
}

type SearchParams = Record<string, string | string[] | undefined>;

export default async function TryOnPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string).slice(0, 200) : "");
  const s = await getStrings();
  const slug = one("product");
  const customerId = await getShopperId();
  const who = await eligibility(customerId);
  const item = who === "ok" && slug ? await getTryOnItem(customerId!, slug) : null;

  // With no piece named, everyone sees the pieces that can be tried on.
  if (!slug && who !== "underage") {
    const pieces = await listAllTryOn(customerId);
    return (
      <Container className="flex flex-col gap-6 py-10">
        <div className="flex flex-col gap-2">
          <h1 className="type-page-title text-peacock">{s.text("tryon.title")}</h1>
          <p className="type-body measure">{s.text("tryon.all.intro")}</p>
          {who === "guest" ? <p className="type-label text-muted">{s.text("tryon.all.guest")}</p> : null}
        </div>
        {pieces.length === 0 ? (
          <p className="type-body">{s.text("tryon.all.empty")}</p>
        ) : (
          <>
            <h2 className="type-section text-peacock">{s.text("tryon.all.count", { n: pieces.length })}</h2>
            <ul className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-5">
              {pieces.map((p) => (
                <li key={p.slug} className="flex flex-col gap-2">
                  <Link href={`/try-on?product=${encodeURIComponent(p.slug)}`} aria-label={s.text("tryon.all.open", { name: p.name })} className="relative block aspect-[4/5] overflow-hidden rounded-panel bg-sage">
                    {p.picture ? <Image src={p.picture.url} srcSet={p.picture.srcSet} alt={p.picture.alt} fill sizes="(min-width: 1280px) 18vw, 45vw" className="object-cover" /> : null}
                  </Link>
                  <h3 className="type-body font-semibold">
                    <Link href={`/try-on?product=${encodeURIComponent(p.slug)}`} className="text-ink no-underline hover:underline">
                      {p.name}
                    </Link>
                  </h3>
                  <p className="type-label text-muted">{p.meta}</p>
                </li>
              ))}
            </ul>
          </>
        )}
        <div>
          <ButtonLink variant="secondary" href="/products">
            {s.text("tryon.back")}
          </ButtonLink>
        </div>
      </Container>
    );
  }

  if (!item) {
    // Every blocked state offers the way back to shopping.
    const here = `/try-on?${new URLSearchParams(Object.keys(params).map((k) => [k, one(k)]))}`;
    return (
      <Container className="flex flex-col items-start gap-4 py-12">
        <h1 className="type-page-title text-peacock">{s.text("tryon.title")}</h1>
        <p className="type-body measure">{s.text(who === "guest" ? "tryon.blocked.guest" : who === "underage" ? "tryon.blocked.underage" : "tryon.blocked.product")}</p>
        <div className="flex flex-wrap gap-3">
          {who === "guest" ? <ButtonLink href={`/login?next=${encodeURIComponent(here)}`}>{s.text("tryon.signin")}</ButtonLink> : null}
          <ButtonLink variant="secondary" href={slug ? `/products/${encodeURIComponent(slug)}` : "/products"}>
            {s.text("tryon.back")}
          </ButtonLink>
        </div>
      </Container>
    );
  }

  const [choices, allowance, policy] = await Promise.all([listChoices(customerId!, item), tryOnRemaining(customerId!), getPolicy()]);
  return (
    <Container className="py-8">
      <TryOnStudio
        copy={s.group("tryon")}
        firstItem={item}
        choices={choices}
        initial={{
          sku: one("variant"),
          colour: one("colour"),
          stitching: one("stitching") === "1",
          stitch: { designs: one("designs"), necklines: one("necklines"), sleeves: one("sleeves"), linings: one("linings") },
        }}
        viewer={viewerKey(customerId!)}
        allowance={allowance}
        days={{ stitching: policy.stitchingDays, customColour: policy.customColourDays }}
        available={Boolean(process.env.GEMINI_API_KEY)}
      />
    </Container>
  );
}

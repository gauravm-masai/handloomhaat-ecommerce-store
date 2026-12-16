import type { Metadata } from "next";
import { TryOnStudio } from "@/components/tryon/TryOnStudio";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { tryOnRemaining } from "@/modules/ai/quota";
import { getStrings } from "@/modules/content/strings";
import { eligibility, getTryOnItem, listChoices, viewerKey } from "@/modules/tryon/service";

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

  const [choices, allowance] = await Promise.all([listChoices(customerId!, item), tryOnRemaining(customerId!)]);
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
        available={Boolean(process.env.GEMINI_API_KEY)}
      />
    </Container>
  );
}

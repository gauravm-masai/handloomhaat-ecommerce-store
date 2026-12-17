import type { Metadata } from "next";
import { ForgetStylist } from "@/components/stylist/ForgetStylist";
import { StylistStudio } from "@/components/stylist/StylistStudio";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { remainingToday } from "@/modules/ai/quota";
import { getStrings } from "@/modules/content/strings";
import { getDb } from "@/lib/db";
import { getAnchor } from "@/modules/stylist/service";
import { viewerKey } from "@/modules/tryon/service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getStrings()).text("stylist.title") };
}

export default async function StylistPage({ searchParams }: { searchParams: Promise<{ with?: string | string[] }> }) {
  const { with: wanted } = await searchParams;
  const slug = typeof wanted === "string" ? wanted.slice(0, 200) : "";
  const s = await getStrings();
  const customerId = await getShopperId();

  if (!customerId) {
    const here = slug ? `/stylist?${new URLSearchParams({ with: slug })}` : "/stylist";
    return (
      <Container className="flex flex-col items-start gap-4 py-12">
        <ForgetStylist />
        <h1 className="type-page-title text-peacock">{s.text("stylist.title")}</h1>
        <p className="type-body measure">{s.text("stylist.blocked.guest")}</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/login?next=${encodeURIComponent(here)}`}>{s.text("stylist.signin")}</ButtonLink>
          <ButtonLink variant="secondary" href="/products">
            {s.text("stylist.browse")}
          </ButtonLink>
        </div>
      </Container>
    );
  }

  const [anchor, allowance, consent] = await Promise.all([
    slug ? getAnchor(customerId, slug) : null,
    remainingToday(customerId),
    getDb().customer.findUnique({ where: { id: customerId }, select: { aiConsentAt: true } }),
  ]);
  return (
    <Container className="flex flex-col gap-6 py-8">
      <div>
        <h1 className="type-page-title text-peacock">{s.text("stylist.title")}</h1>
        <p className="type-body measure text-ink">{s.text("stylist.intro")}</p>
      </div>
      <StylistStudio key={anchor?.slug ?? ""} copy={s.group("stylist")} viewer={viewerKey(customerId)} anchor={anchor} allowance={allowance} aiConsent={Boolean(consent?.aiConsentAt)} available={Boolean(process.env.GEMINI_API_KEY)} />
    </Container>
  );
}

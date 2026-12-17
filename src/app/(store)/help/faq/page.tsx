import type { Metadata } from "next";
import Link from "next/link";
import { FaqBrowser } from "@/components/help/FaqBrowser";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { WovenEdges } from "@/components/ui/WovenEdges";
import { Container } from "@/components/ui/Container";
import { faqEntries } from "@/modules/content/faq";
import { getStrings } from "@/modules/content/strings";

// Public and the same for everyone: it reads the store's words and nothing about the shopper.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("faq.title"), description: s.text("faq.description"), alternates: { canonical: "/help/faq" } };
}

export default async function FaqPage() {
  const s = await getStrings();
  const copy = s.group("faq");
  // Read from the groups, so an unpublished entry is left out without a "missing string" report.
  const words: Record<string, Record<string, string>> = { "after.faq": s.group("after.faq"), faq: copy };
  const entries = faqEntries((key) => (key.startsWith("faq.") ? words.faq[key.slice("faq.".length)] : words["after.faq"][key.slice("after.faq.".length)]) ?? "");

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("order.crumb.label")}
        items={[
          { label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href },
          { label: s.text("faq.crumb.help"), href: "/help" },
          { label: s.text("faq.crumb") },
        ]}
      />
      <div className="relative mb-6 overflow-hidden rounded-panel bg-parchment px-4 py-8 text-center">
        <WovenEdges />
        <p className="type-label text-muted">{s.text("faq.eyebrow")}</p>
        <h1 className="type-page-title text-peacock">{s.text("faq.title")}</h1>
      </div>
      <FaqBrowser entries={entries} copy={copy} />
      <p className="mt-6">
        <Link href="/terms" className="type-label inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
          {s.text("faq.terms")}
        </Link>
      </p>
    </Container>
  );
}

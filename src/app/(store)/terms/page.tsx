import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/checkout/PrintButton";
import { TermsContents } from "@/components/help/TermsContents";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { WovenEdges } from "@/components/ui/WovenEdges";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";

/** The ids are the anchors other pages link to. Keep them when the wording changes. */
const SECTIONS = ["scope", "account", "craft", "custom", "orders", "delivery", "cancellation", "returns", "refunds", "rewards", "privacy", "reviews", "help", "versions"] as const;

// Related pages under a section: the key of the link's label, and where it goes.
const RELATED: Partial<Record<(typeof SECTIONS)[number], [string, string][]>> = {
  craft: [["terms.before.returns", "#returns"]],
  cancellation: [["terms.support", "/help"]],
  returns: [["terms.returns", "/account/returns"], ["terms.support", "/help"]],
  privacy: [["terms.privacy", "/privacy"], ["terms.support", "/help"]],
  help: [["terms.faq", "/help/faq"]],
};

const LINK = "type-label inline-flex min-h-11 items-center text-peacock underline underline-offset-4";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("terms.title"), description: s.text("terms.description"), alternates: { canonical: "/terms" } };
}

export default async function TermsPage() {
  const s = await getStrings();
  const sections = SECTIONS.map((id) => {
    const words = s.group(`terms.s.${id}`);
    const paragraphs = Object.keys(words)
      .filter((k) => /^p\d+$/.test(k))
      .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
      .map((k) => words[k]);
    return { id, title: words.title ?? "", paragraphs };
  });

  return (
    <Container className="pb-16">
      <div className="print:hidden">
        <Breadcrumb
          label={s.text("order.crumb.label")}
          items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("terms.crumb") }]}
        />
      </div>
      <div className="relative overflow-hidden rounded-panel bg-parchment px-4 py-8 text-center">
        <WovenEdges />
        <p className="type-label text-muted">{s.text("terms.eyebrow")}</p>
        <h1 className="type-page-title text-peacock">{s.text("terms.title")}</h1>
        <p className="type-body mt-2">{s.text("terms.subtitle")}</p>
        <p className="type-label mt-2 font-semibold">{s.text("terms.effective")}</p>
        <div className="mt-4 print:hidden">
          <PrintButton label={s.text("terms.print")} />
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[17rem_1fr] print:block">
        <div>
          <TermsContents label={s.text("terms.contents")} items={sections.map(({ id, title }) => ({ id, title }))} />
        </div>
        <article className="min-w-0 break-words">
          <div className="rounded-panel bg-sage p-6">
            <h2 className="type-body font-semibold text-peacock">{s.text("terms.before.title")}</h2>
            <p className="type-body measure mt-1">{s.text("terms.before.body")}</p>
            <div className="flex flex-wrap gap-x-6 print:hidden">
              <a href="#custom" className={LINK}>{s.text("terms.before.custom")}</a>
              <a href="#cancellation" className={LINK}>{s.text("terms.before.cancel")}</a>
              <a href="#returns" className={LINK}>{s.text("terms.before.returns")}</a>
            </div>
          </div>

          {sections.map((section, i) => (
            <section key={section.id} id={section.id} className="scroll-mt-28 border-b border-sage py-6">
              <h2 className="type-section text-peacock print:break-after-avoid">
                <span className="mr-3 text-muted">{String(i + 1).padStart(2, "0")}</span>
                {section.title}
              </h2>
              {section.paragraphs.map((p) => (
                <p key={p} className="type-body measure mt-3">
                  {p}
                </p>
              ))}
              {section.id === "help" ? (
                <div className="mt-4 rounded-panel bg-parchment p-4 print:break-inside-avoid">
                  <h3 className="type-body font-semibold text-peacock">{s.text("terms.contacts.title")}</h3>
                  <p className="type-body measure mt-2">{s.text("terms.contacts.body")}</p>
                  <Link href="/help" className={`${LINK} print:hidden`}>
                    {s.text("terms.contacts.cta")}
                  </Link>
                </div>
              ) : null}
              {RELATED[section.id] ? (
                <p className="flex flex-wrap gap-x-6 print:hidden">
                  {RELATED[section.id]!.map(([key, href]) => (
                    <Link key={href} href={href} className={LINK}>
                      {s.text(key)}
                    </Link>
                  ))}
                </p>
              ) : null}
            </section>
          ))}
          <a href="#main" className={`${LINK} mt-4 print:hidden`}>
            {s.text("terms.top")}
          </a>
        </article>
      </div>
    </Container>
  );
}

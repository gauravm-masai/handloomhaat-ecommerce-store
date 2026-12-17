import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacy" };

export default async function PrivacyPage() {
  const s = await getStrings();
  const sections = [
    { heading: s.text("privacy.cookies.heading"), body: s.text("privacy.cookies.body") },
    { heading: s.text("privacy.visits.heading"), body: s.text("privacy.visits.body") },
    { heading: s.text("privacy.ai.heading"), body: s.text("privacy.ai.body") },
    { heading: s.text("privacy.photos.heading"), body: s.text("privacy.photos.body") },
    { heading: s.text("privacy.providers.heading"), body: s.text("privacy.providers.body") },
    { heading: s.text("privacy.retention.heading"), body: s.text("privacy.retention.body") },
    { heading: s.text("privacy.account.heading"), body: s.text("privacy.account.body") },
  ];
  const related = [s.link("privacy.links.terms"), s.link("privacy.links.support")];
  return (
    <Container className="pb-16 pt-8">
      <h1 className="type-page-title text-peacock">{s.text("privacy.title")}</h1>
      <p className="type-body measure mt-4">{s.text("privacy.intro")}</p>
      {sections.map((section) => (
        <section key={section.heading} className="mt-8">
          <h2 className="type-section text-peacock">{section.heading}</h2>
          <p className="type-body measure mt-2">{section.body}</p>
        </section>
      ))}
      <section className="mt-8" aria-labelledby="privacy-related">
        <h2 id="privacy-related" className="type-section text-peacock">
          {s.text("privacy.links.heading")}
        </h2>
        <ul className="mt-2 flex flex-col">
          {related.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Container>
  );
}

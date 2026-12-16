import type { Metadata } from "next";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacy" };

export default async function PrivacyPage() {
  const s = await getStrings();
  const sections = [
    { heading: s.text("privacy.cookies.heading"), body: s.text("privacy.cookies.body") },
    { heading: s.text("privacy.visits.heading"), body: s.text("privacy.visits.body") },
    { heading: s.text("privacy.account.heading"), body: s.text("privacy.account.body") },
  ];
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
    </Container>
  );
}

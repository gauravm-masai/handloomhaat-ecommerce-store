import type { Metadata } from "next";
import { LookView } from "@/components/editorial/LookView";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";
import { getLook } from "@/modules/editorial/queries";

// Read on every request: a published, paused or expired look shows on the next load.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("lookbook.meta.title"), description: s.text("lookbook.meta.description") };
}

/** The lookbook opens on its first look; each look has its own address. */
export default async function LookbookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [s, look] = await Promise.all([getStrings(), getLook(null)]);
  if (!look) {
    const link = s.link("lookbook.empty.link");
    return (
      <Container className="py-16">
        <h1 className="type-page-title text-peacock">{s.text("lookbook.empty.heading")}</h1>
        <p className="type-body measure mt-3">{s.text("lookbook.empty.body")}</p>
        <ButtonLink href={link.href} className="mt-6">
          {link.label}
        </ButtonLink>
      </Container>
    );
  }
  return <LookView look={look} searchParams={await searchParams} />;
}

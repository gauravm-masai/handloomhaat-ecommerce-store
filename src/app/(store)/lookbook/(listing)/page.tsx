import type { Metadata } from "next";
import { LookView } from "@/components/editorial/LookView";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";
import { getLook, getStories } from "@/modules/editorial/queries";

// Read on every request: a published, paused or expired look shows on the next load.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("lookbook.meta.title"), description: s.text("lookbook.meta.description") };
}

/** The lookbook opens on its first look; each look has its own address. */
export default async function LookbookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [s, look, stories] = await Promise.all([getStrings(), getLook(null), getStories(null)]);
  if (!look) {
    // Never send a visitor from one empty page to another: with no stories either, point to the shop.
    const hasStories = stories.total > 0;
    const link = s.link(hasStories ? "lookbook.empty.link" : "lookbook.empty.shop");
    return (
      <Container className="py-16">
        <h1 className="type-page-title text-peacock">{s.text("lookbook.empty.heading")}</h1>
        <p className="type-body measure mt-3">{s.text(hasStories ? "lookbook.empty.body" : "lookbook.empty.body.shop")}</p>
        <ButtonLink href={link.href} className="mt-6">
          {link.label}
        </ButtonLink>
      </Container>
    );
  }
  return <LookView look={look} searchParams={await searchParams} />;
}

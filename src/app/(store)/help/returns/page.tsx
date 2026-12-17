import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

// The returns and exchanges policy is public: anyone may read it before buying.
// Starting or following a return is private and lives under My Account, which asks guests to sign in
// and brings them straight back to /account/returns.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return { title: s.text("terms.s.returns.title"), alternates: { canonical: "/help/returns" } };
}

export default async function ReturnsPolicyPage() {
  const s = await getStrings();
  const words = s.group("terms.s.returns");
  const paragraphs = ["p1", "p2", "p3"].map((k) => words[k]).filter(Boolean);
  const support = s.link("terms.support");
  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("listing.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: words.title }]}
      />
      <h1 className="type-page-title text-peacock">{words.title}</h1>
      {paragraphs.map((p) => (
        <p key={p} className="type-body measure mt-3">
          {p}
        </p>
      ))}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
        <ButtonLink href="/account/returns">{s.text("terms.returns")}</ButtonLink>
        <Link href="/help" className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
          {support.label}
        </Link>
        <Link href="/terms#returns" className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
          {s.text("terms.title")}
        </Link>
      </div>
    </Container>
  );
}

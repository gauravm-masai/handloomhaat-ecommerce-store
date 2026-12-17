import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { FooterLogo } from "@/components/ui/Logo";
import { getFooterNav } from "@/modules/content/nav";
import { getStrings } from "@/modules/content/strings";
import { NewsletterForm } from "./NewsletterForm";

/** Peacock footer: stacked logo, grouped links from the database, and the newsletter sign-up. */
export async function SiteFooter() {
  const [groups, strings] = await Promise.all([getFooterNav(), getStrings()]);
  return (
    <footer data-surface="peacock" className="mt-24 bg-peacock text-ivory print:hidden">
      <Container className="grid gap-12 py-12 lg:grid-cols-[auto_1fr_auto]">
        <div className="flex flex-col gap-4">
          <FooterLogo />
          <p className="type-label measure text-ivory">{strings.text("footer.tagline")}</p>
        </div>
        {groups.length > 0 ? (
          <nav aria-label={strings.text("footer.nav")} className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {groups.map((g) => (
              <div key={g.heading}>
                <h2 className="type-body mb-3 font-semibold">{g.heading}</h2>
                <ul className="flex flex-col gap-1">
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="type-label inline-block py-2 text-ivory underline">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        ) : null}
        <div className="max-w-sm">
          <h2 className="type-body mb-1 font-semibold">{strings.text("footer.newsletter.heading")}</h2>
          <p className="type-label mb-3 text-ivory">{strings.text("footer.newsletter.body")}</p>
          <NewsletterForm
            copy={{
              label: strings.text("footer.newsletter.label"),
              placeholder: strings.text("footer.newsletter.placeholder"),
              submit: strings.text("footer.newsletter.submit"),
              pending: strings.text("footer.newsletter.pending"),
              messages: {
                subscribed: strings.text("footer.newsletter.subscribed"),
                duplicate: strings.text("footer.newsletter.duplicate"),
                invalid: strings.text("footer.newsletter.invalid"),
                failed: strings.text("footer.newsletter.failed"),
              },
            }}
          />
        </div>
      </Container>
      <Container className="flex flex-wrap items-center justify-between gap-4 border-t border-gold py-4">
        <p className="type-label text-ivory">{strings.text("footer.legal", { year: new Date().getFullYear() })}</p>
        <span className="flex flex-wrap gap-x-4">
          {["footer.faq", "footer.terms", "footer.privacy"].map((key) =>
            strings.text(key) ? (
              <Link key={key} href={strings.link(key).href} className="type-label inline-flex min-h-11 items-center text-ivory underline">
                {strings.text(key)}
              </Link>
            ) : null,
          )}
        </span>
        <a href="#main" className="type-label inline-flex min-h-11 items-center text-ivory underline">
          {strings.text("footer.top")}
        </a>
      </Container>
    </footer>
  );
}

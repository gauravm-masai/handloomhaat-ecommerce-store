import Link from "next/link";
import { FooterLogo } from "@/components/ui/Logo";
import { getFooterNav } from "@/modules/content/nav";
import { getStrings } from "@/modules/content/strings";
import { NewsletterForm } from "./NewsletterForm";

const small = "text-[13px] text-ivory no-underline transition-colors hover:text-parchment";

/**
 * Slim peacock footer, no taller than the header: the logo, every footer link
 * from the database in one run, and the sign-up on the first line; the legal
 * line and the small links on the second.
 */
export async function SiteFooter() {
  const [groups, strings] = await Promise.all([getFooterNav(), getStrings()]);
  const links = groups.flatMap((g) => g.links);
  return (
    <footer data-surface="peacock" className="mt-12 bg-peacock px-[3.3%] py-2 text-ivory print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <FooterLogo />
        {links.length > 0 ? (
          <nav aria-label={strings.text("footer.nav")} className="flex min-w-0 flex-1 flex-wrap justify-center gap-x-3 gap-y-1">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={small}>
                {l.label}
              </Link>
            ))}
          </nav>
        ) : null}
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
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 border-t border-parchment/30 pt-1.5">
        <p className="text-[12px] text-parchment">{strings.text("footer.legal", { year: new Date().getFullYear() })}</p>
        <span className="flex flex-wrap gap-x-4">
          {["footer.faq", "footer.terms", "footer.privacy"].map((key) =>
            strings.text(key) ? (
              <Link key={key} href={strings.link(key).href} className={small}>
                {strings.text(key)}
              </Link>
            ) : null,
          )}
          <a href="#main" className={small}>
            {strings.text("footer.top")}
          </a>
        </span>
      </div>
    </footer>
  );
}

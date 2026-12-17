import Link from "next/link";
import { FooterLogo } from "@/components/ui/Logo";
import { getFooterNav } from "@/modules/content/nav";
import { getStrings } from "@/modules/content/strings";
import { NewsletterForm } from "./NewsletterForm";

/** Peacock footer: stacked logo, grouped links from the database, and the newsletter sign-up. */
export async function SiteFooter() {
  const [groups, strings] = await Promise.all([getFooterNav(), getStrings()]);
  return (
    <footer data-surface="peacock" className="mt-[4.875rem] bg-peacock px-[5%] py-14 text-ivory print:hidden">
      <div className="grid gap-x-5 gap-y-[30px] lg:grid-cols-[1fr_1fr_1fr_1.4fr]">
        <div className="flex flex-col gap-4">
          <FooterLogo />
          <p className="max-w-[54ch] text-[13px] text-parchment">{strings.text("footer.tagline")}</p>
        </div>
        {groups.length > 0 ? (
          <nav aria-label={strings.text("footer.nav")} className="grid grid-cols-2 gap-x-5 gap-y-[30px] sm:grid-cols-3 lg:col-span-2 lg:col-start-2 lg:row-start-1">
            {groups.map((g) => (
              <div key={g.heading}>
                <h2 className="font-serif text-[25px] font-semibold leading-[1.08] tracking-[-0.02em]">{g.heading}</h2>
                <ul>
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="my-[9px] inline-block text-[15px] text-ivory no-underline transition-colors hover:text-parchment">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        ) : null}
        <div className="lg:col-start-4 lg:row-start-1">
          <h2 className="font-serif text-[25px] font-semibold leading-[1.08] tracking-[-0.02em]">{strings.text("footer.newsletter.heading")}</h2>
          <p className="my-[9px] text-[15px] text-ivory">{strings.text("footer.newsletter.body")}</p>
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
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-parchment/30 pt-4">
        <p className="text-[13px] text-parchment">{strings.text("footer.legal", { year: new Date().getFullYear() })}</p>
        <span className="flex flex-wrap gap-x-4">
          {["footer.faq", "footer.terms", "footer.privacy"].map((key) =>
            strings.text(key) ? (
              <Link key={key} href={strings.link(key).href} className="inline-flex min-h-11 items-center text-[15px] text-ivory no-underline hover:text-parchment">
                {strings.text(key)}
              </Link>
            ) : null,
          )}
        </span>
        <a href="#main" className="inline-flex min-h-11 items-center text-[15px] text-ivory no-underline hover:text-parchment">
          {strings.text("footer.top")}
        </a>
      </div>
    </footer>
  );
}

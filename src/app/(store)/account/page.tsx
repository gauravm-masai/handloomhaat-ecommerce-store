import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CloseForm, PasswordForm, ProfileForm, SignOutButton } from "@/components/account/AccountForms";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { eraseAfterYears, getAccountSummary } from "@/modules/auth/service";
import { getStrings } from "@/modules/content/strings";
import { getMemberState } from "@/modules/loyalty/service";
import { getDb } from "@/lib/db";

// Private: read on every request, never shared between shoppers.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My account" };

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-field-border py-8">
      <h2 id={id} className="type-section mb-5 text-peacock">
        {title}
      </h2>
      {children}
    </section>
  );
}

// Confirmations that arrive with a redirect. Only these words are accepted from the address bar.
const NOTICES = { password: "auth.account.password.done" } as const;

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account");
  const [s, account, years] = await Promise.all([getStrings(), getAccountSummary(customerId), eraseAfterYears()]);
  if (!account) redirect("/login?next=/account");
  const member = await getMemberState(getDb(), customerId, new Date());
  const copy = s.group("auth");

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("auth.account.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("auth.account.title") }]}
      />
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="type-page-title text-peacock">{s.text("auth.account.title")}</h1>
        <SignOutButton label={s.text("auth.account.signout")} />
      </div>
      {notice && notice in NOTICES ? (
        <p role="status" className="type-body mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock">
          {s.text(NOTICES[notice as keyof typeof NOTICES])}
        </p>
      ) : null}
      <p className="type-body mb-6">{s.text("auth.account.hello", { name: account.name })}</p>
      <Section id="orders" title={s.text("after.account.heading")}>
        <p className="type-body measure mb-4">{s.text("after.account.body")}</p>
        <ButtonLink href={s.link("after.account.link").href} variant="secondary">
          {s.text("after.account.link")}
        </ButtonLink>
      </Section>
      <Section id="wishlist" title={s.text("wishlist.account.heading")}>
        <p className="type-body measure mb-4">{s.text("wishlist.account.body")}</p>
        <ButtonLink href="/wishlist" variant="secondary">
          {s.text("wishlist.account.link")}
        </ButtonLink>
      </Section>
      <Section id="membership" title={s.text("membership.account.heading")}>
        <p className="type-body measure mb-4">
          {member ? s.text("membership.account.joined", { tier: s.text(`membership.tier.${member.tier}`), points: member.pointsAvailable }) : s.text("membership.account.none")}
        </p>
        <ButtonLink href={s.link("membership.account.link").href} variant="secondary">
          {s.text("membership.account.link")}
        </ButtonLink>
      </Section>
      <Section id="profile" title={s.text("auth.account.profile.title")}>
        <ProfileForm copy={copy} name={account.name} email={account.email} birthDate={account.birthDate} />
      </Section>
      <Section id="password" title={s.text("auth.account.password.title")}>
        <PasswordForm copy={copy} />
      </Section>
      <Section id="close" title={s.text("auth.account.close.title")}>
        <p className="type-body measure mb-5">{s.text("auth.account.close.warning", { years })}</p>
        <CloseForm copy={copy} />
      </Section>
    </Container>
  );
}

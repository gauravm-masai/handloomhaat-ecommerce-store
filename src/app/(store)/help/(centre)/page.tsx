import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { SupportCentre } from "@/components/support/SupportCentre";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { hasAiConsent } from "@/modules/ai/consent";
import { remainingToday } from "@/modules/ai/quota";
import { HELP_FAQ_IDS } from "@/modules/content/faq";
import { getStrings } from "@/modules/content/strings";
import { getSupportOrders } from "@/modules/support/options";
import { listTickets } from "@/modules/support/tickets";

// Public FAQs. Chat, orders and tickets are private to the signed-in shopper, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customer support" };

const text = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const STAGES = ["PLACED", "BEING_MADE", "READY", "PACKING", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;

export default async function HelpPage({ searchParams }: { searchParams: Promise<{ order?: string | string[]; line?: string | string[] }> }) {
  const query = await searchParams;
  const [s, customerId] = await Promise.all([getStrings(), getShopperId()]);
  const here = text(query.order) ? `/help?order=${text(query.order)}${text(query.line) ? `&line=${text(query.line)}` : ""}` : "/help";

  const [orders, tickets, quota, aiConsent] = customerId
    ? await Promise.all([getSupportOrders(customerId), listTickets(customerId), remainingToday(customerId), hasAiConsent(customerId)])
    : [[], [], { left: 0, limit: 0 }, false];
  // The order and line in the address only preselect; they count only if they are the signed-in shopper's own.
  const chosen = orders.find((o) => o.id === text(query.order));
  const line = chosen?.lines.find((l) => l.id === text(query.line));

  const body = (
    <>
      <h1 className="type-page-title text-peacock">{s.text("support.title")}</h1>
      {/* A signed-in shopper is not told to sign in. */}
      <p className="type-body measure mt-2">{s.text(customerId ? "after.help.intro.member" : "after.help.intro")}</p>

      {customerId ? (
        <SupportCentre
          orders={orders}
          initialOrder={chosen?.id ?? ""}
          initialLine={line?.id ?? ""}
          left={quota.left}
          limit={quota.limit}
          aiConsent={aiConsent}
          tickets={tickets}
          stageLabels={Object.fromEntries(STAGES.map((k) => [k, s.text(`after.stage.${k}`)]))}
          copy={s.group("support")}
        />
      ) : (
        <div className="mt-6 rounded-panel bg-sage p-6">
          <h2 className="type-section text-peacock">{s.text("support.guest.title")}</h2>
          <p className="type-body mt-2">{s.text("support.guest.body")}</p>
          <ButtonLink href={`/login?next=${encodeURIComponent(here)}`} className="mt-4">
            {s.text("support.guest.cta")}
          </ButtonLink>
        </div>
      )}

      <h2 className="type-section mt-10 border-t border-field-border pt-6 text-peacock">{s.text("after.help.faq.title")}</h2>
      <div className="mt-2">
        {HELP_FAQ_IDS.map((k) => (
          <details key={k} className="border-b border-sage py-3">
            <summary className="type-body min-h-11 cursor-pointer font-semibold text-peacock">{s.text(`after.faq.${k}.q`)}</summary>
            <p className="type-body measure mt-2">{s.text(`after.faq.${k}.a`)}</p>
          </details>
        ))}
      </div>
      <ButtonLink href={s.link("after.help.faq.all").href} className="mt-4">
        {s.text("after.help.faq.all")}
      </ButtonLink>
      <p className="type-body measure mt-8">
        {s.text("help.legal.lead")}{" "}
        {[s.link("help.legal.privacy"), s.link("help.legal.terms")].map((l, i) => (
          <span key={l.href}>
            {i > 0 ? " · " : ""}
            <Link href={l.href} className="font-semibold text-peacock underline underline-offset-4">
              {l.label}
            </Link>
          </span>
        ))}
      </p>
    </>
  );

  // A signed-in shopper keeps the My Account menu; a guest sees the plain page.
  if (customerId) return <AccountShell current={s.text("after.help.crumb")}>{body}</AccountShell>;
  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("order.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("after.help.crumb") }]}
      />
      {body}
    </Container>
  );
}

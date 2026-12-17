import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OrderThumbs } from "@/components/orders/OrderThumbs";
import { ButtonLink } from "@/components/ui/Button";
import { getDb } from "@/lib/db";
import { formatInr } from "@/lib/money";
import { formatCount } from "@/lib/number";
import { pluralise } from "@/lib/plural";
import { getShopperId } from "@/lib/session";
import { countSaved } from "@/modules/account/service";
import { getAccountSummary } from "@/modules/auth/service";
import { getStrings } from "@/modules/content/strings";
import { getMemberState } from "@/modules/loyalty/service";
import { listOrders } from "@/modules/orders/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My account" };

export default async function AccountOverviewPage() {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account");
  const [s, account, orders, saved, member] = await Promise.all([
    getStrings(),
    getAccountSummary(customerId),
    listOrders(customerId),
    countSaved(customerId),
    getMemberState(getDb(), customerId, new Date()),
  ]);
  if (!account) redirect("/login?next=/account");
  const latest = orders[0] ?? null;
  const metrics = [
    { href: "/account/orders", n: formatCount(orders.length), label: s.text("acct.overview.metric.orders") },
    { href: "/account/wishlist", n: formatCount(saved), label: s.text("acct.overview.metric.saved") },
    { href: "/membership", n: formatCount(member?.pointsAvailable ?? 0), label: s.text("acct.overview.metric.points") },
  ];
  const link = "type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4";

  return (
    <div>
      <section aria-labelledby="welcome" className="rounded-panel bg-parchment p-8">
        <p className="type-label text-tobacco">{member ? s.text("acct.overview.tier", { tier: s.text(`membership.tier.${member.tier}`) }) : s.text("acct.overview.nomember")}</p>
        <h2 id="welcome" className="type-section mt-1 text-peacock">
          {s.text("acct.overview.welcome", { name: account.name.split(" ")[0] })}
        </h2>
        <p className="type-body measure mb-5 mt-2">{s.text("acct.overview.sub")}</p>
        <ButtonLink href="/account/orders">{s.text("acct.overview.cta")}</ButtonLink>
      </section>

      <ul className="my-6 grid grid-cols-3 border-y border-field-border">
        {metrics.map((m, i) => (
          <li key={m.href} className={i > 0 ? "border-l border-field-border" : ""}>
            <Link href={m.href} className="block min-h-11 p-4 text-peacock no-underline hover:bg-sage">
              <strong className="type-section block tabular-nums">{m.n}</strong>
              <span className="type-label">{m.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="latest" className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="latest" className="type-section text-peacock">
            {s.text("acct.overview.latest")}
          </h2>
          <Link href="/account/orders" className={link}>
            {s.text("acct.overview.all")}
          </Link>
        </div>
        {latest ? (
          <div className="flex flex-wrap items-center gap-4 border-b border-field-border py-4">
            <OrderThumbs thumbs={latest.thumbs} more={Math.max(0, latest.itemCount - latest.thumbs.length)} />
            <div className="min-w-0 flex-1">
              <p className="type-body font-semibold">{s.text("after.stage.option", { number: latest.number, stage: s.text(`after.stage.${latest.stage}`) })}</p>
              <p className="type-label text-muted">
                {s.text("acct.order.meta", { date: latest.placedLabel, items: pluralise({ one: s.text("common.pieces.one"), other: s.text("common.pieces.other") }, latest.itemCount), total: formatInr(latest.totalPaise) })}
              </p>
            </div>
            <Link href={`/account/orders/${latest.id}`} className={link}>
              {s.text(latest.stage === "DELIVERED" || latest.stage === "CANCELLED" ? "acct.order.view" : "acct.overview.order.open")}
            </Link>
          </div>
        ) : (
          <div className="rounded-panel bg-sage p-6">
            <p className="type-body mb-4">{s.text("acct.overview.noorders")}</p>
            <ButtonLink href="/" variant="secondary">
              {s.text("acct.overview.browse")}
            </ButtonLink>
          </div>
        )}
      </section>

      <section aria-labelledby="settings">
        <h2 id="settings" className="type-section mb-3 text-peacock">
          {s.text("acct.overview.settings")}
        </h2>
        <ul className="flex flex-wrap gap-x-6">
          <li>
            <Link href="/account/profile" className={link}>
              {s.text("acct.overview.edit")}
            </Link>
          </li>
          <li>
            <Link href="/account/security" className={link}>
              {s.text("acct.overview.password")}
            </Link>
          </li>
          <li>
            <Link href="/account/preferences" className={link}>
              {s.text("acct.overview.consent")}
            </Link>
          </li>
        </ul>
        <p className="type-label mt-4 text-muted">{s.text("auth.account.hello", { name: account.name })}</p>
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OrderThumbs } from "@/components/orders/OrderThumbs";
import { ButtonLink } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import { pluralise } from "@/lib/plural";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { listOrders } from "@/modules/orders/service";
import { filterOrders, orderListHref, paginate, readOrderQuery, STATUS_FILTERS } from "@/modules/orders/list";

// Private: each shopper sees only their own orders, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My orders" };

const field = "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";
const link = "type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = readOrderQuery(await searchParams);
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/orders");
  const [s, orders] = await Promise.all([getStrings(), listOrders(customerId)]);

  const kept = filterOrders(orders, query);
  const view = paginate(kept, query.page);
  const filtered = query.q !== "" || query.status !== "all" || query.from !== "" || query.to !== "";
  const pieces = (n: number) => pluralise({ one: s.text("common.pieces.one"), other: s.text("common.pieces.other") }, n);

  return (
    <div>
      <h2 className="type-section text-peacock">{s.text("after.orders.title")}</h2>
      <p className="type-body measure mt-2">{s.text("after.orders.intro")}</p>
      {orders.length === 0 ? (
        <div className="mt-8 rounded-panel bg-sage p-8">
          <h2 className="type-section text-peacock">{s.text("after.orders.empty.heading")}</h2>
          <p className="type-body measure mt-2">{s.text("after.orders.empty.body")}</p>
          <ButtonLink href={s.link("after.orders.empty.cta").href} className="mt-5">
            {s.text("after.orders.empty.cta")}
          </ButtonLink>
        </div>
      ) : (
        <>
          <form action="/account/orders" method="get" role="search" aria-label={s.text("acct.orders.filter.label")} className="mt-6 flex flex-wrap items-end gap-x-4 gap-y-3">
            <div className="flex min-w-56 flex-1 flex-col">
              <label htmlFor="o-q" className="type-label mb-1 font-medium">{s.text("acct.orders.filter.search")}</label>
              <input id="o-q" type="search" name="q" defaultValue={query.q} maxLength={60} placeholder={s.text("acct.orders.filter.search.hint")} className={field} />
            </div>
            <div className="flex flex-col">
              <label htmlFor="o-status" className="type-label mb-1 font-medium">{s.text("acct.orders.filter.status")}</label>
              <select id="o-status" name="status" defaultValue={query.status} className={field}>
                {STATUS_FILTERS.map((k) => (
                  <option key={k} value={k}>{s.text(`acct.orders.status.${k}`)}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col">
              <label htmlFor="o-from" className="type-label mb-1 font-medium">{s.text("acct.orders.filter.from")}</label>
              <input id="o-from" type="date" name="from" defaultValue={query.from} className={field} />
            </div>
            <div className="flex flex-col">
              <label htmlFor="o-to" className="type-label mb-1 font-medium">{s.text("acct.orders.filter.to")}</label>
              <input id="o-to" type="date" name="to" defaultValue={query.to} className={field} />
            </div>
            <button type="submit" className="type-body min-h-11 rounded-control bg-peacock px-5 text-ivory">{s.text("acct.orders.filter.apply")}</button>
            {filtered ? <Link href="/account/orders" className={link}>{s.text("acct.orders.filter.clear")}</Link> : null}
          </form>

          <p role="status" className="type-label mt-4 text-muted">
            {s.text("acct.orders.count", { shown: view.rows.length, total: view.total, all: orders.length })}
          </p>

          {view.rows.length === 0 ? (
            <div className="mt-4 rounded-panel bg-sage p-6">
              <p className="type-body">{s.text("acct.orders.none")}</p>
              <Link href="/account/orders" className={`${link} mt-2`}>{s.text("acct.orders.filter.clear")}</Link>
            </div>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-sage border-y border-sage">
              {view.rows.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-4 py-4">
                  <OrderThumbs thumbs={o.thumbs} more={Math.max(0, o.itemCount - o.thumbs.length)} />
                  <div className="min-w-0 flex-1">
                    <p className="type-body font-semibold">{s.text("after.stage.option", { number: o.number, stage: s.text(`after.stage.${o.stage}`) })}</p>
                    <p className="type-label text-muted">{s.text("acct.order.meta", { date: o.placedLabel, items: pieces(o.itemCount), total: formatInr(o.totalPaise) })}</p>
                    <p className="type-label truncate text-muted">{o.names.join(" · ")}</p>
                  </div>
                  <Link href={`/account/orders/${o.id}`} className={link}>
                    {s.text(o.stage === "DELIVERED" || o.stage === "CANCELLED" ? "acct.order.view" : "after.orders.open")}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {view.pages > 1 ? (
            <nav aria-label={s.text("acct.orders.pages")} className="mt-6 flex flex-wrap items-center justify-between gap-3">
              {view.page > 1 ? <Link href={orderListHref(query, view.page - 1)} rel="prev" className={link}>{s.text("acct.orders.prev")}</Link> : <span />}
              <p className="type-label text-muted">{s.text("acct.orders.page", { page: view.page, pages: view.pages })}</p>
              {view.page < view.pages ? <Link href={orderListHref(query, view.page + 1)} rel="next" className={link}>{s.text("acct.orders.next")}</Link> : <span />}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LiveOrder } from "@/components/orders/LiveOrder";
import { Progress } from "@/components/orders/Progress";
import { StartReturn } from "@/components/orders/StartReturn";
import { ButtonLink } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import { getShopperId } from "@/lib/session";
import { getStrings } from "@/modules/content/strings";
import { getReturnLines, type RequestView, type ReturnLine } from "@/modules/returns/service";
import { ELIGIBILITY_FILTERS, filterReturnLines, groupByOrder, readReturnsQuery, REFUND_FILTERS, type Eligibility } from "@/modules/returns/view";

// Private: each shopper sees only their own lines, read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Returns & exchanges" };

const CODE = /^RET-[0-9A-F]{6}$/;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const field = "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";
const BUCKETS: Eligibility[] = ["eligible", "requested", "expired"];

function step(r: RequestView): "REVIEW" | "REJECTED" | "REQUESTED" | "PICKED_UP" | "RECEIVED" | "REMEDY" {
  if (r.waiting) return "REVIEW";
  if (r.status === "REJECTED") return "REJECTED";
  return r.status === "REQUESTED" ? "REQUESTED" : r.status === "PICKED_UP" ? "PICKED_UP" : r.status === "RECEIVED" ? "RECEIVED" : "REMEDY";
}

export default async function ReturnsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account/returns");
  const [s, lines] = await Promise.all([getStrings(), getReturnLines(customerId)]);
  const query = readReturnsQuery(q);
  const shown = filterReturnLines(lines, query);
  const groups = groupByOrder(shown);
  const filtered = query.show !== "all" || query.refund !== "all";

  const done = one(q.done);
  const existing = one(q.existing);
  const focus = one(q.line);
  const notice = done && CODE.test(done) ? s.text("returns.done", { code: done }) : existing && CODE.test(existing) ? s.text("returns.existing", { code: existing }) : "";

  const remedies = (["REFUND", "EXCHANGE"] as const).map((value) => ({ value, label: s.text(`returns.remedy.${value}`) }));
  const active = lines.find((l) => l.request && !l.request.finished)?.request;
  const stepLabel = (r: RequestView) => {
    const k = step(r);
    return s.text(k === "REMEDY" ? (r.remedy === "EXCHANGE" ? "returns.req.step.EXCHANGE" : "returns.req.step.REFUND") : `returns.req.step.${k}`);
  };

  const panel = (l: ReturnLine, r: RequestView) => {
    const k = step(r);
    const steps = [
      { id: "REQUESTED", label: s.text("returns.req.step.REQUESTED") },
      { id: "PICKED_UP", label: s.text("returns.req.step.PICKED_UP") },
      { id: "RECEIVED", label: s.text("returns.req.step.RECEIVED") },
      { id: "REMEDY", label: s.text(r.remedy === "EXCHANGE" ? "returns.req.step.EXCHANGE" : "returns.req.step.REFUND") },
    ];
    const method = l.paymentMethod ? s.text(`checkout.method.${l.paymentMethod}`) : "";
    return (
      <div className="mt-3 rounded-panel border border-field-border p-4">
        <p className="type-label font-semibold uppercase tracking-wider text-madder">{s.text("returns.req.label", { code: r.code, remedy: s.text(`returns.remedy.${r.remedy}`) })}</p>
        <h4 className="type-section mt-1 text-peacock">{stepLabel(r)}</h4>
        {k === "REVIEW" || k === "REJECTED" ? (
          <p className="type-body mt-3">{s.text(k === "REVIEW" ? "returns.review.note" : "returns.req.declined")}</p>
        ) : (
          <Progress label={s.text("returns.req.progress")} steps={steps} current={k} />
        )}
        <p className="type-body mt-3">{s.text("returns.req.meta", { reason: s.text(`returns.reason.${r.reason}`), date: r.createdLabel })}</p>
        {r.note ? <p className="type-label mt-1 whitespace-pre-wrap break-words text-muted">{r.note}</p> : null}
        {k === "REJECTED" ? null : (
          <p className="type-body mt-2">
            {r.remedy === "EXCHANGE" ? s.text("returns.req.exchange") : s.text("returns.req.refund", { amount: formatInr(l.amountPaise), method })}
          </p>
        )}
        {r.refund ? <p className="type-label mt-1 text-muted">{s.text(`after.refund.${r.refund.status}`)}</p> : null}
        {r.replacement ? (
          <ButtonLink href={`/account/orders/${r.replacement.id}`} className="mt-3">
            {s.text("returns.req.track", { number: r.replacement.number })}
          </ButtonLink>
        ) : null}
      </div>
    );
  };

  const renderLine = (l: ReturnLine) => (
    <li key={l.itemId} id={`line-${l.itemId}`} aria-current={focus === l.itemId ? "true" : undefined} className="grid grid-cols-[6rem_1fr] gap-4 py-5 sm:grid-cols-[8rem_1fr] sm:gap-5">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
                    {l.imageUrl ? <Image src={l.imageUrl} alt="" fill sizes="8rem" className="object-cover" /> : null}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="type-label font-semibold uppercase tracking-wider text-madder">{l.eyebrow}</p>
                    <h3 className="type-body text-lg font-semibold text-peacock">{l.name}</h3>
                    <p className="type-label text-muted">{l.details.join(" · ")}</p>
                    <p className="type-body">{formatInr(l.amountPaise)}</p>
                    <p className="type-label text-muted">{s.text("returns.line.meta", { number: l.orderNumber, date: l.deliveredLabel })}</p>
                    {l.request ? (
                      panel(l, l.request)
                    ) : (
                      <p className="type-body mt-1">
                        {l.block === null ? s.text("returns.line.eligible", { date: l.eligibleThroughLabel }) : l.block === "CANCELLED" ? s.text("returns.line.cancelled") : s.text("returns.line.closed")}
                        {l.customised && l.block === null ? ` · ${s.text("returns.line.customised")}` : ""}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
                      {!l.request && (l.block === null || l.lateReasons.length > 0) ? (
                        <StartReturn
                          orderId={l.orderId}
                          itemId={l.itemId}
                          name={l.name}
                          meta={`${l.orderNumber} · ${l.details.join(" · ")}`}
                          reasons={(l.block === null ? l.reasons : l.lateReasons).map((value) => ({ value, label: s.text(`returns.reason.${value}`) }))}
                          startLabel={s.text(l.block === null ? "returns.start" : "returns.late.start")}
                          reviewNote={l.block !== null ? s.text("returns.late.note") : l.reviewed ? s.text("returns.review.note") : ""}
                          remedies={remedies}
                          amountLabel={formatInr(l.amountPaise)}
                          method={l.paymentMethod ? s.text(`checkout.method.${l.paymentMethod}`) : ""}
                          pickup={`${l.pickup.name}|${[l.pickup.lines, l.pickup.city].filter(Boolean).join(", ")}`}
                          copy={s.group("returns")}
                        />
                      ) : null}
                      <Link href={`/help?order=${l.orderId}&line=${l.itemId}`} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                        {s.text("returns.help")}
                      </Link>
                      <Link href={`/account/orders/${l.orderId}`} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                        {s.text("returns.order")}
                      </Link>
                    </div>
                  </div>
                </li>
  );

  return (
    <div>
      <p className="type-label font-semibold uppercase tracking-wider text-madder">{s.text("returns.eyebrow")}</p>
      <h2 className="type-section text-peacock">{s.text("returns.title")}</h2>
      <p className="type-body measure mt-2">{s.text("returns.intro")}</p>
      {notice ? (
        <p role="status" className="type-body mt-4 rounded-control border border-peacock bg-sage p-3 text-peacock">
          {notice}
        </p>
      ) : null}
      <LiveOrder
        stage={lines.map((l) => l.request?.status ?? "").join(",")}
        finished={!active}
        announcement={active ? s.text("returns.live", { code: active.code, status: stepLabel(active) }) : ""}
        offline={s.text("after.offline")}
      />

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(18rem,1fr)] lg:items-start">
        <div>
          {lines.length === 0 ? (
            <div className="rounded-panel bg-sage p-8">
              <h2 className="type-section text-peacock">{s.text("returns.empty.heading")}</h2>
              <p className="type-body measure mt-2">{s.text("returns.empty.body")}</p>
              <ButtonLink href={s.link("returns.empty.cta").href} className="mt-5">
                {s.text("returns.empty.cta")}
              </ButtonLink>
            </div>
          ) : (
            <>
            <form action="/account/returns" method="get" role="search" aria-label={s.text("returns.filter.label")} className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3">
              <div className="flex flex-col">
                <label htmlFor="r-show" className="type-label mb-1 font-medium">{s.text("returns.filter.show")}</label>
                <select id="r-show" name="show" defaultValue={query.show} className={field}>
                  {ELIGIBILITY_FILTERS.map((k) => (
                    <option key={k} value={k}>{s.text(`returns.filter.show.${k}`)}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label htmlFor="r-refund" className="type-label mb-1 font-medium">{s.text("returns.filter.refund")}</label>
                <select id="r-refund" name="refund" defaultValue={query.refund} className={field}>
                  {REFUND_FILTERS.map((k) => (
                    <option key={k} value={k}>{s.text(`returns.filter.refund.${k}`)}</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="type-body min-h-11 rounded-control bg-peacock px-5 text-ivory">{s.text("returns.filter.apply")}</button>
              {filtered ? <Link href="/account/returns" className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">{s.text("returns.filter.clear")}</Link> : null}
            </form>
            <p role="status" className="type-label mb-2 text-muted">{s.text("returns.filter.count", { shown: shown.length, total: lines.length })}</p>
            {shown.length === 0 ? (
              <p className="type-body rounded-panel bg-sage p-6">{s.text("returns.filter.none")}</p>
            ) : (
            <ul className="flex flex-col divide-y divide-sage border-y border-sage">
              {groups.map((g) => (
                <li key={g.orderId} className="py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <h3 className="type-body text-lg font-semibold text-peacock">{g.orderNumber}</h3>
                    <p className="type-label text-muted">{s.text("returns.group.delivered", { date: g.deliveredLabel })}</p>
                  </div>
                  {BUCKETS.map((bucket) => {
                    const items = g.buckets[bucket];
                    if (items.length === 0) return null;
                    const list = <ul className="flex flex-col divide-y divide-sage">{items.map(renderLine)}</ul>;
                    return (
                      <section key={bucket} aria-label={s.text(`returns.bucket.${bucket}`)} className="mt-3">
                        {bucket === "expired" && query.show !== "expired" && !items.some((l) => l.itemId === focus) ? (
                          <details>
                            <summary className="type-label min-h-11 cursor-pointer py-3 font-semibold text-muted">{s.text("returns.bucket.expired.summary", { n: items.length })}</summary>
                            {list}
                          </details>
                        ) : (
                          <>
                            <h4 className="type-label font-semibold uppercase tracking-wider text-madder">{s.text(`returns.bucket.${bucket}`)}</h4>
                            {list}
                          </>
                        )}
                      </section>
                    );
                  })}
                </li>
              ))}
            </ul>
            )}
            </>
          )}
        </div>
        <aside className="flex flex-col gap-5">
          <section className="rounded-panel border-t-2 border-gold bg-parchment p-6">
            <h2 className="type-section text-peacock">{s.text("returns.side.title")}</h2>
            <p className="type-body mt-2">{s.text("returns.side.a")}</p>
            <p className="type-body mt-2">{s.text("returns.side.b")}</p>
            <p className="type-body mt-2">{s.text("returns.side.c")}</p>
            <ButtonLink href={s.link("returns.side.cta").href} className="mt-4">
              {s.text("returns.side.cta")}
            </ButtonLink>
          </section>
          <section className="rounded-panel bg-sage p-6">
            <h3 className="type-body font-semibold text-peacock">{s.text("returns.refunds.title")}</h3>
            <p className="type-body mt-1">{s.text("returns.refunds.body")}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { periodParams } from "@/modules/analytics/period";
import type { Products } from "@/modules/analytics/products";
import { DIMENSIONS } from "@/modules/analytics/products-rules";
import { control, PageHeading, Panel, td, textButton, th } from "../ui";
import { PeriodBar } from "./PeriodBar";
import { RefreshButton } from "./RefreshButton";
import { ANALYTICS_PATH, ReportFooter } from "./shared";

const PATH = `${ANALYTICS_PATH}/products`;
const count = (n: number) => n.toLocaleString("en-IN");

export function ProductsView({ report: r, today }: { report: Products; today: string }) {
  // The chosen filters and order, carried across dates and pages. The default order is left out.
  const chosen = Object.fromEntries(Object.entries({ ...r.filters, sort: r.sort === "value" ? "value" : "" }).filter(([, value]) => value));
  const href = (extra: Record<string, string>) => {
    const text = new URLSearchParams({ ...periodParams(r.period), ...chosen, ...extra }).toString();
    return text ? `${PATH}?${text}` : PATH;
  };
  const figures: [string, string][] = [
    ["Units ordered", count(r.units)],
    ["Personalised units", count(r.personalised)],
    ["Custom colour", count(r.customColour)],
    ["Stitched", count(r.stitched)],
    ["Both services", count(r.both)],
  ];
  const money: [string, string][] = [
    ["Merchandise", formatInr(r.merchandisePaise)],
    ["+ Custom colour", formatInr(r.colourPaise)],
    ["+ Stitching", formatInr(r.stitchingPaise)],
    ["− Gift coupons", formatInr(r.couponPaise)],
    ["= Booked sales", formatInr(r.bookedPaise)],
  ];

  return (
    <>
      <PageHeading title="Products & crafts" action={<RefreshButton />} />
      <PeriodBar path={PATH} period={r.period} today={today} keep={chosen} />

      {/* Keyed by the choices, so the lists follow a reset. */}
      <form key={JSON.stringify(chosen)} method="get" action={PATH} className="mb-4 flex flex-wrap items-end gap-3">
        {Object.entries(periodParams(r.period)).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {DIMENSIONS.map((d) => (
          <label key={d.key} className="type-label flex flex-col gap-1 font-medium">
            {d.label}
            <select name={d.key} defaultValue={r.filters[d.key]} className={cn(control, "max-w-56")}>
              <option value="">{d.all}</option>
              {r.options[d.key].map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="type-label flex flex-col gap-1 font-medium">
          Rank by
          <select name="sort" defaultValue={r.sort} className={control}>
            <option value="units">Units ordered</option>
            <option value="value">Merchandise value</option>
          </select>
        </label>
        <Button type="submit" variant="accent">
          Apply filters
        </Button>
        {r.filtered ? (
          <Link href={href(Object.fromEntries(DIMENSIONS.map((d) => [d.key, ""])))} className={textButton}>
            Clear filters
          </Link>
        ) : null}
      </form>

      <dl className="mb-4 grid gap-4 sm:grid-cols-3 xl:grid-cols-5">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-panel bg-sage p-5">
            <dt className="type-label text-peacock">{label}</dt>
            <dd className="type-section tabular-nums text-peacock">{value}</dd>
          </div>
        ))}
      </dl>

      <Panel>
        <h2 className="type-section px-5 pt-4 text-peacock">How the booking adds up{r.filtered ? " · filtered lines" : ""}</h2>
        <dl className="flex flex-wrap gap-x-10 gap-y-3 px-5 py-4 tabular-nums">
          {money.map(([label, value]) => (
            <div key={label}>
              <dt className="type-label text-muted">{label}</dt>
              <dd className="type-body font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="type-label px-5 pb-4 text-muted">
          Merchandise is after discounts and points. Delivery is free. Pieces cancelled later stay, as they were booked; exchange replacements are left out.
        </p>
      </Panel>

      <div className="mt-4">
        <Panel>
          <h2 className="type-section px-5 py-4 text-peacock">Product ranking · by {r.sort === "value" ? "merchandise value" : "units"}</h2>
          {r.total === 0 ? (
            <p className="type-body p-5">{r.filtered ? "No product matches these filters in this period." : "No units were ordered in this period."}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse tabular-nums">
                  <caption className="sr-only">Product ranking</caption>
                  <thead className="bg-sage">
                    <tr>
                      {["Rank", "Product", "Weave", "Artisan", "Units", "Merchandise"].map((h) => (
                        <th key={h} scope="col" className={th}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.rows.map((row) => (
                      <tr key={row.productId} className="border-t border-parchment">
                        <td className={td}>{row.rank}</td>
                        <th scope="row" className={`${td} text-left font-medium`}>
                          {row.name}
                        </th>
                        <td className={td}>{row.weave}</td>
                        <td className={td}>{row.maker}</td>
                        <td className={td}>{count(row.units)}</td>
                        <td className={td}>{formatInr(row.paise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-parchment px-5 py-3">
                <p className="type-label text-muted">
                  {count(r.total)} products · page {r.page} of {r.pages}
                </p>
                <div className="flex gap-4">
                  {r.page > 1 ? (
                    <Link href={href({ page: String(r.page - 1) })} scroll={false} className={textButton}>
                      Previous
                    </Link>
                  ) : null}
                  {r.page < r.pages ? (
                    <Link href={href({ page: String(r.page + 1) })} scroll={false} className={textButton}>
                      Next
                    </Link>
                  ) : null}
                </div>
              </nav>
            </>
          )}
        </Panel>
      </div>
      <ReportFooter refreshedAt={r.refreshedAt} />
    </>
  );
}

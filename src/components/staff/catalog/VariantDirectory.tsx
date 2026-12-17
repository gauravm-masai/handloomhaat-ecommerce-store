"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { productSearch, STATUS_LABELS } from "@/modules/catalog/staff/query";
import type { VariantDirectoryData } from "@/modules/catalog/staff/variants";
import { PageHeading, Panel, Pill, td, textButton, th } from "../ui";
import { DirectoryPager, FilterBar, useDirectoryFilters } from "./filters";

export function VariantDirectory({ data, canEdit }: { data: VariantDirectoryData; canEdit: boolean }) {
  const { query, rows, total, page, pages, options, showPrices } = data;
  const filters = useDirectoryFilters(query);
  const { go, clear, pending, filtered } = filters;
  // The editor's Back link returns to this list as it is now.
  const from = encodeURIComponent(`/internal/catalog/variants${productSearch(query)}`);

  return (
    <>
      <PageHeading title={showPrices ? "Variants & prices" : "Variants"} action={showPrices ? <p className="type-label text-muted">Base prices include tax</p> : undefined} />
      <Panel>
        <FilterBar query={query} options={options} filters={filters} />
        <p role="status" className="sr-only">
          {pending ? "Loading SKUs" : `${total} SKUs`}
        </p>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 border-t border-parchment p-10 text-center">
            <p className="type-body">{filtered ? "No SKUs match these filters." : "There are no SKUs yet."}</p>
            {filtered ? (
              <Button variant="secondary" onClick={clear}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className={cn("relative overflow-x-auto", pending && "opacity-60")} aria-busy={pending || undefined}>
            <table className="w-full border-collapse">
              <caption className="sr-only">Variants and prices</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th} aria-sort={query.sort === "asc" ? "ascending" : "descending"}>
                    <button type="button" className="min-h-8 font-semibold uppercase tracking-wider" onClick={() => go({ sort: query.sort === "asc" ? "desc" : "asc" })}>
                      Product {query.sort === "asc" ? "↑" : "↓"}
                    </button>
                  </th>
                  <th scope="col" className={th}>Colour / size</th>
                  {showPrices ? <th scope="col" className={th}>Base price</th> : null}
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-parchment hover:bg-sage/40">
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <span className="relative block h-15 w-12 shrink-0 overflow-hidden rounded-control bg-sage">
                          {row.picture ? <CatalogImage src={row.picture.url} srcSet={row.picture.srcSet} alt={row.picture.alt} fill sizes="48px" className="object-cover" /> : null}
                        </span>
                        <span>
                          <span className="block font-semibold">{row.name}</span>
                          <span className="block text-muted">{row.sku}</span>
                        </span>
                      </div>
                    </td>
                    <td className={td}>{[row.colour, row.size].filter(Boolean).join(" · ") || "No options"}</td>
                    {showPrices ? <td className={cn(td, "font-semibold")}>{formatInr(row.pricePaise!)}</td> : null}
                    <td className={td}>
                      <Pill tone={row.active && row.status === "PUBLISHED" ? "plain" : "off"}>{row.active ? STATUS_LABELS[row.status] : "Retired"}</Pill>
                    </td>
                    <td className={cn(td, "text-right")}>
                      <Link href={`/internal/catalog/products/${row.productId}?tab=variants&from=${from}`} className={textButton} aria-label={`${canEdit ? "Edit" : "Open"} ${row.sku}`}>
                        {canEdit ? "Edit" : "Open"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total > 0 ? <DirectoryPager page={page} pages={pages} total={total} pending={pending} onPage={(n) => go({ page: n })} /> : null}
      </Panel>
    </>
  );
}

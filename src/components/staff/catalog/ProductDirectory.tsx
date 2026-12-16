"use client";

import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import type { ProductDirectoryData, ProductRow } from "@/modules/catalog/staff/products";
import { productSearch, STATUS_LABELS } from "@/modules/catalog/staff/query";
import { PageHeading, Panel, Pill, td, textButton, th } from "../ui";
import { DirectoryPager, FilterBar, useDirectoryFilters } from "./filters";

const skus = (n: number) => `${n} ${n === 1 ? "SKU" : "SKUs"}`;

export function ProductDirectory({ data, canEdit }: { data: ProductDirectoryData; canEdit: boolean }) {
  const { query, rows, total, page, pages, options, showPrices } = data;
  const filters = useDirectoryFilters(query);
  const { go, clear, pending, filtered } = filters;

  return (
    <>
      <PageHeading
        title="Products"
        action={
          canEdit ? (
            <ButtonLink href="/internal/catalog/products/new" variant="accent">
              ＋ Add product
            </ButtonLink>
          ) : undefined
        }
      />
      <Panel>
        <FilterBar query={query} options={options} filters={filters} />

        <p role="status" className="sr-only">
          {pending ? "Loading products" : `${total} products`}
        </p>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 border-t border-parchment p-10 text-center">
            <p className="type-body">{filtered ? "No products match these filters." : "There are no products yet."}</p>
            {filtered ? (
              <Button variant="secondary" onClick={clear}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className={cn("relative overflow-x-auto", pending && "opacity-60")} aria-busy={pending || undefined}>
            <table className="w-full border-collapse">
              <caption className="sr-only">Products</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th} aria-sort={query.sort === "asc" ? "ascending" : "descending"}>
                    <button type="button" className="min-h-8 font-semibold uppercase tracking-wider" onClick={() => go({ sort: query.sort === "asc" ? "desc" : "asc" })}>
                      Product {query.sort === "asc" ? "↑" : "↓"}
                    </button>
                  </th>
                  <th scope="col" className={th}>Weave / fabric</th>
                  <th scope="col" className={th}>{showPrices ? "Base price" : "SKUs"}</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Row key={row.id} row={row} showPrices={showPrices} canEdit={canEdit} from={productSearch(query)} />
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

function Row({ row, showPrices, canEdit, from }: { row: ProductRow; showPrices: boolean; canEdit: boolean; from: string }) {
  // Only what a guest can open: drafts, withdrawn and member-only pieces have no public page.
  const onStore = row.status === "PUBLISHED" && !row.memberOnly;
  return (
    <tr className="border-t border-parchment hover:bg-sage/40">
      <td className={td}>
        <div className="flex items-center gap-3">
          <span className="relative block h-15 w-12 shrink-0 overflow-hidden rounded-control bg-sage">
            {row.cover ? <CatalogImage src={row.cover.url} srcSet={row.cover.srcSet} alt={row.cover.alt} fill sizes="48px" className="object-cover" /> : null}
          </span>
          <span>
            <span className="block font-semibold">{row.name}</span>
            <span className="block text-muted">{row.code}</span>
            {row.memberOnly ? <span className="block text-muted">Members only</span> : null}
          </span>
        </div>
      </td>
      <td className={td}>
        <span className="block">{row.weave ?? "Not set"}</span>
        <span className="block text-muted">{row.fabric ?? "Not set"}</span>
      </td>
      <td className={td}>
        {showPrices ? <span className="block font-semibold">{row.pricePaise === null ? "No price" : formatInr(row.pricePaise)}</span> : null}
        <span className="block text-muted">{skus(row.skuCount)}</span>
      </td>
      <td className={td}>
        <Pill tone={row.status === "PUBLISHED" ? "plain" : "off"}>{STATUS_LABELS[row.status]}</Pill>
      </td>
      <td className={cn(td, "text-right")}>
        <Link
          href={`/internal/catalog/products/${row.id}?from=${encodeURIComponent(`/internal/catalog/products${from}`)}`}
          className={cn(textButton, "mr-4")}
          aria-label={`${canEdit ? "Edit" : "Open"} ${row.name}`}
        >
          {canEdit ? "Edit" : "Open"}
        </Link>
        {onStore ? (
          <Link href={`/products/${row.slug}`} target="_blank" className={textButton} aria-label={`View ${row.name} in the store (new tab)`}>
            View
          </Link>
        ) : null}
      </td>
    </tr>
  );
}

"use client";

// The search, filters and paging shared by the product and SKU lists.
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { DirectoryOptions } from "@/modules/catalog/staff/products";
import { PRODUCT_PAGE_SIZE, productQuerySchema, productSearch, STATUS_LABELS, type ProductQuery } from "@/modules/catalog/staff/query";
import { control, textButton } from "../ui";

const NO_FILTERS = productQuerySchema.parse({});

/** Filters and the page live in the address, so they survive a reload and the back button. */
export function useDirectoryFilters(query: ProductQuery) {
  const router = useRouter();
  const path = usePathname();
  const [search, setSearch] = useState(query.q);
  const [pending, startTransition] = useTransition();
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(debounce.current), []);

  const go = (changes: Partial<ProductQuery>) => {
    // Any move cancels a search still waiting to be sent, or it would undo this one.
    clearTimeout(debounce.current);
    const next = { ...query, q: search, page: 1, ...changes };
    startTransition(() => router.replace(`${path}${productSearch(next)}`, { scroll: false }));
  };
  const type = (q: string) => {
    setSearch(q);
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => go({ q }), 300);
  };
  const clear = () => {
    setSearch("");
    go(NO_FILTERS);
  };
  const filtered = productSearch({ ...query, sort: "asc", page: 1 }) !== "";
  return { search, type, go, clear, pending, filtered };
}

type Props = { query: ProductQuery; options: DirectoryOptions; filters: ReturnType<typeof useDirectoryFilters> };

export function FilterBar({ query, options, filters: { search, type, go, clear } }: Props) {
  const select = (key: "category" | "status" | "weave" | "fabric" | "state" | "collection", label: string, all: string, choices: [string, string][]) => (
    <select aria-label={label} value={query[key]} onChange={(e) => go({ [key]: e.target.value })} className={cn(control, "min-w-40 flex-1")}>
      <option value="">{all}</option>
      {choices.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );
  const byId = (list: { id: string; label: string }[]) => list.map((o): [string, string] => [o.id, o.label]);
  const byName = (list: string[]) => list.map((v): [string, string] => [v, v]);

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search name, code or SKU"
          placeholder="Search name, code or SKU"
          value={search}
          maxLength={100}
          onChange={(e) => type(e.target.value)}
          className={cn(control, "min-w-56 flex-[2]")}
        />
        {select("category", "Category", "All categories", byId(options.categories))}
        {select("status", "Status", "All statuses", Object.entries(STATUS_LABELS))}
        <button type="button" className={textButton} onClick={clear}>
          Clear
        </button>
      </div>
      <div className="flex flex-wrap gap-3">
        {select("weave", "Weave", "All weaves", byName(options.weaves))}
        {select("fabric", "Fabric", "All fabrics", byName(options.fabrics))}
        {select("state", "State", "All states", byName(options.states))}
        {select("collection", "Collection", "All collections", byId(options.collections))}
      </div>
    </div>
  );
}

type PagerProps = { page: number; pages: number; total: number; pending: boolean; onPage: (page: number) => void };

export function DirectoryPager({ page, pages, total, pending, onPage }: PagerProps) {
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-parchment px-4 py-3">
      <p className="type-label text-muted">
        Showing {(page - 1) * PRODUCT_PAGE_SIZE + 1}–{Math.min(page * PRODUCT_PAGE_SIZE, total)} of {total}
      </p>
      <div className="flex items-center gap-3">
        <Button variant="secondary" disabled={page <= 1 || pending} onClick={() => onPage(page - 1)}>
          ‹ Previous
        </Button>
        <p className="type-label">
          Page {page} of {pages}
        </p>
        <Button variant="secondary" disabled={page >= pages || pending} onClick={() => onPage(page + 1)}>
          Next ›
        </Button>
      </div>
    </nav>
  );
}

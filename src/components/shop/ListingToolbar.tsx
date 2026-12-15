"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { useListing } from "./ListingShell";

export type ToolbarCopy = {
  filters: string;
  search: string;
  searchPlaceholder: string;
  sort: string;
  collection: string;
  allCollections: string;
};

const DEBOUNCE_MS = 300;

const selectClass =
  "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/** Search, collection and sort, with the count of results between them. */
export function ListingToolbar({
  copy,
  count,
  query,
  collection,
  collections,
  sort,
  sorts,
}: {
  copy: ToolbarCopy;
  /** The announced count, such as "27 products". */
  count: string;
  query: string;
  collection: string | null;
  collections: { value: string; label: string }[];
  sort: string;
  sorts: { value: string; label: string }[];
}) {
  const { update, toggleFilters, filtersOpen } = useListing();
  // The box keeps what was typed; the address follows 300 ms after the last key.
  const [text, setText] = useState(query);
  const [sent, setSent] = useState(query);
  const [seen, setSeen] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // When the address changes by something other than this box (a removed chip,
  // Back), the box follows it. A change this box sent itself is ignored.
  if (query !== seen) {
    setSeen(query);
    if (query !== sent) {
      setText(query);
      setSent(query);
    }
  }

  const typed = (value: string) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setSent(value.trim());
      update((params) => (value.trim() ? params.set("q", value.trim()) : params.delete("q")), { replace: true });
    }, DEBOUNCE_MS);
  };

  const set = (key: string, value: string, empty: string) =>
    update((params) => (value === empty ? params.delete(key) : params.set(key, value)));

  return (
    <div className="flex flex-wrap items-center gap-3 py-5">
      <button
        type="button"
        onClick={toggleFilters}
        aria-expanded={filtersOpen}
        aria-controls="listing-filters"
        className={cn(selectClass, "font-medium lg:hidden")}
      >
        {copy.filters}
      </button>
      <p aria-live="polite" className="type-body mr-auto font-semibold text-ink">
        {count}
      </p>
      <div className="relative w-full sm:w-64">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={text}
          onChange={(e) => typed(e.target.value)}
          aria-label={copy.search}
          placeholder={copy.searchPlaceholder}
          className={cn(selectClass, "w-full pl-10 placeholder:text-muted")}
        />
      </div>
      {collections.length > 0 ? (
        <select aria-label={copy.collection} value={collection ?? ""} onChange={(e) => set("collection", e.target.value, "")} className={cn(selectClass, "max-w-full")}>
          <option value="">{copy.allCollections}</option>
          {collections.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      ) : null}
      <select aria-label={copy.sort} value={sort} onChange={(e) => set("sort", e.target.value, "featured")} className={cn(selectClass, "max-w-full")}>
        {sorts.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  );
}

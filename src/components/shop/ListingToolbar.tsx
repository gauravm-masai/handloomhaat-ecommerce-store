"use client";

import { cn } from "@/lib/cn";
import { useImageSearch } from "./ImageSearch";
import { useListing } from "./ListingShell";

export type ToolbarCopy = {
  filters: string;
  sort: string;
  collection: string;
  allCollections: string;
};

const selectClass =
  "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/** The count of results, with collection and sort. */
export function ListingToolbar({
  copy,
  count,
  collection,
  collections,
  sort,
  sorts,
}: {
  copy: ToolbarCopy;
  /** The announced count, such as "27 products". */
  count: string;
  collection: string | null;
  collections: { value: string; label: string }[];
  sort: string;
  sorts: { value: string; label: string }[];
}) {
  const { update, toggleFilters, filtersOpen } = useListing();
  // With a reference picture, its own panel counts the pieces shown.
  const { reference } = useImageSearch();

  const set = (key: string, value: string, empty: string) =>
    update((params) => (value === empty ? params.delete(key) : params.set(key, value)));

  return (
    <div className="flex flex-wrap items-center gap-3 py-3">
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
        {reference ? "" : count}
      </p>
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

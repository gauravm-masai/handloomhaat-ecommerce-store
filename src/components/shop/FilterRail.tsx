"use client";

import Link from "next/link";
import { useOptimistic, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { FacetKey } from "@/modules/storefront/listing-query";
import { useListing } from "./ListingShell";

export type RailOption = { value: string; label: string; count: number; selected: boolean };
export type RailGroup = { key: FacetKey; label: string; options: RailOption[]; open: boolean };

/**
 * The facet rail. Each box is a real checkbox with its own label. Ticking one
 * moves to the new address straight away. Within a group the choices are
 * "or"; between groups they are "and".
 */
export function FilterRail({
  groups,
  copy,
  clearHref,
  anySelected,
  range,
}: {
  groups: RailGroup[];
  copy: { heading: string; clear: string };
  clearHref: string;
  anySelected: boolean;
  /** The category choice and the shopper's own price range. */
  range: ReactNode;
}) {
  const { update, filtersOpen } = useListing();
  // A box ticks the moment it is clicked; the server's answer then confirms or corrects it.
  const [shown, mark] = useOptimistic(groups, (current, change: { key: string; value: string; on: boolean }) =>
    current.map((g) =>
      g.key === change.key ? { ...g, options: g.options.map((o) => (o.value === change.value ? { ...o, selected: change.on } : o)) } : g,
    ),
  );

  const toggle = (key: string, value: string, on: boolean) =>
    update(
      (params) => {
        const rest = params.getAll(key).filter((v) => v !== value);
        params.delete(key);
        for (const v of rest) params.append(key, v);
        if (on) params.append(key, value);
      },
      { optimistic: () => mark({ key, value, on }) },
    );

  return (
    <aside
      id="listing-filters"
      aria-label={copy.heading}
      className={cn("border-t border-gold lg:block lg:w-52 lg:shrink-0", filtersOpen ? "mb-6 block" : "hidden")}
    >
      <div className="flex items-center justify-between py-3">
        <h2 className="type-body font-semibold text-peacock">{copy.heading}</h2>
        {anySelected ? (
          <Link href={clearHref} scroll={false} className="type-label font-medium text-peacock underline underline-offset-4">
            {copy.clear}
          </Link>
        ) : null}
      </div>
      {range}
      {shown.map((group) => (
        <details key={group.key} open={group.open || group.options.some((o) => o.selected)} className="border-b border-sage py-1">
          <summary className="type-body min-h-11 cursor-pointer list-none py-2.5 font-medium text-ink [&::-webkit-details-marker]:hidden">
            {group.label}
          </summary>
          <ul className="max-h-72 overflow-y-auto pb-2">
            {group.options.map((option) => {
              const id = `facet-${group.key}-${option.value}`;
              // Nothing matches, so ticking it could only give an empty page; a ticked box stays free to untick.
              const off = option.count === 0 && !option.selected;
              return (
                <li key={option.value}>
                  <label htmlFor={id} className={cn("type-label flex min-h-9 items-center gap-2 py-1 text-ink", off ? "cursor-not-allowed" : "cursor-pointer")}>
                    <input
                      id={id}
                      type="checkbox"
                      checked={option.selected}
                      disabled={off}
                      onChange={(e) => toggle(group.key, option.value, e.target.checked)}
                      className="size-4 accent-peacock"
                    />
                    <span className={cn(off && "text-muted")}>{option.label}</span>
                    <span className="ml-auto text-muted">{option.count}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </aside>
  );
}

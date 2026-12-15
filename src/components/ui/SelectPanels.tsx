"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type SelectPanel = {
  id: string;
  label: string;
  panel: ReactNode;
  /** Where this item's marker sits on the map, in percent. Items without one are in the list only. */
  marker?: { x: number; y: number } | null;
};

/**
 * A labelled dropdown that switches between panels rendered on the server. With
 * a `map`, the same choice can also be made by pressing a marker on it, and the
 * two stay in step.
 */
export function SelectPanels({
  items,
  label,
  map,
  mapCredit,
}: {
  items: SelectPanel[];
  label: string;
  map?: ReactNode;
  mapCredit?: string;
}) {
  const id = useId();
  const [selected, setSelected] = useState(items[0]?.id);
  if (items.length === 0) return null;

  const picker = (
    <div>
      <label htmlFor={id} className="type-label mb-2 block font-medium">
        {label}
      </label>
      <select
        id={id}
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink"
      >
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      {items.map((item) => (
        <div key={item.id} hidden={item.id !== selected} className="mt-6" aria-live="polite">
          {item.panel}
        </div>
      ))}
    </div>
  );

  if (!map) return picker;
  return (
    <div className="grid gap-8 lg:grid-cols-[2fr_3fr] lg:items-start">
      <figure className="mx-auto w-full max-w-sm text-peacock lg:max-w-none">
        <div className="relative">
          {map}
          {items.map((item) =>
            item.marker ? (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-pressed={item.id === selected}
                title={item.label}
                onClick={() => setSelected(item.id)}
                style={{ left: `${item.marker.x}%`, top: `${item.marker.y}%` }}
                className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
              >
                <span
                  className={cn(
                    "block rounded-full border-2 border-peacock transition-all",
                    item.id === selected ? "size-4 bg-madder" : "size-3 bg-ivory",
                  )}
                />
              </button>
            ) : null,
          )}
        </div>
        {mapCredit ? <figcaption className="type-label mt-2 text-muted">{mapCredit}</figcaption> : null}
      </figure>
      {picker}
    </div>
  );
}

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
  lead,
}: {
  items: SelectPanel[];
  label: string;
  map?: ReactNode;
  mapCredit?: string;
  /** The section heading. It shares one row with the dropdown, as in the homepage wireframe. */
  lead?: ReactNode;
}) {
  const id = useId();
  const [selected, setSelected] = useState(items[0]?.id);
  if (items.length === 0) return null;

  const picker = (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="rounded-[2px] border border-taupe bg-ivory p-3 text-[15px] text-ink"
      >
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
  const panels = items.map((item) => (
    <div key={item.id} hidden={item.id !== selected} aria-live="polite">
      {item.panel}
    </div>
  ));

  return (
    <div>
      <div className="mb-[26px] flex flex-wrap items-center justify-between gap-5">
        {lead}
        {picker}
      </div>
      {map ? (
        <div className="grid bg-sage lg:grid-cols-2 lg:items-center">
          <figure className="relative m-5 text-peacock">
            <div className="relative mx-auto w-fit max-w-full [&_svg]:h-[490px] [&_svg]:w-auto [&_svg]:max-w-full">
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
            {mapCredit ? <figcaption className="mt-2 text-[13px] text-taupe">{mapCredit}</figcaption> : null}
          </figure>
          <div>{panels}</div>
        </div>
      ) : (
        panels
      )}
    </div>
  );
}

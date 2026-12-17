"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { SupportOrder } from "@/modules/support/options";

type Copy = Record<string, string>;

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (w, k: string) => String(v[k] ?? w));

/** The words a shopper might type to find an order: its number, its date, its stage and its product names. */
const haystack = (o: SupportOrder, stage: string) => [o.number, o.placed, stage, ...o.lines.map((l) => l.name)].join(" ").toLowerCase();

/** The line shown for an order: number, date, first product (and how many more) and where it is. */
export function describe(o: SupportOrder, stage: string, copy: Copy): string {
  const first = o.lines[0]?.name ?? "";
  const more = o.lines.length > 1 ? ` ${fill(copy["chat.picker.more"], { n: o.lines.length - 1 })}` : "";
  return [o.number, o.placed, first + more, stage].filter(Boolean).join(" · ");
}

/**
 * A searchable list of the shopper's orders. Typing narrows it by order number, product
 * name or date, so a long history never needs scrolling. Each order shows its number,
 * date and products. Arrow keys, Enter and Escape work as in any list box.
 */
export function OrderPicker({ orders, value, stageLabels, copy, onChange }: { orders: SupportOrder[]; value: string; stageLabels: Record<string, string>; copy: Copy; onChange: (id: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const selected = orders.find((o) => o.id === value);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = useMemo(
    () => orders.filter((o) => words.every((w) => haystack(o, stageLabels[o.stage] ?? "").includes(w))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, query, stageLabels],
  );
  // Index 0 is "no order selected"; orders follow.
  const total = shown.length + 1;

  function choose(orderId: string) {
    onChange(orderId);
    setOpen(false);
    setQuery("");
  }

  function key(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(total - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      choose(active === 0 ? "" : shown[active - 1].id);
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  }

  return (
    <div
      ref={box}
      className="relative min-w-0 flex-1"
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <label htmlFor={`${id}-input`} className="type-label mb-1 block font-medium text-ink">
        {copy["chat.order"]}
      </label>
      <input
        id={`${id}-input`}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        value={open ? query : selected ? describe(selected, stageLabels[selected.stage] ?? "", copy) : ""}
        placeholder={copy["chat.picker.placeholder"]}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(e.target.value.trim() ? 1 : 0);
          setOpen(true);
        }}
        onKeyDown={key}
        className="type-body min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink placeholder:text-muted"
      />
      {open ? (
        <ul id={`${id}-list`} role="listbox" aria-label={copy["chat.order"]} className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-control border border-field-border bg-ivory shadow-lg">
          {[{ id: "", label: copy["chat.noOrder"] }, ...shown.map((o) => ({ id: o.id, label: describe(o, stageLabels[o.stage] ?? "", copy) }))].map((o, i) => (
            <li
              key={o.id || "none"}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={o.id === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o.id)}
              onMouseEnter={() => setActive(i)}
              className={`type-body cursor-pointer px-3 py-2 ${i === active ? "bg-sage" : ""} ${o.id === value ? "font-semibold" : ""}`}
            >
              {o.label}
            </li>
          ))}
          {shown.length === 0 ? <li role="presentation" className="type-label px-3 py-2 text-muted">{fill(copy["chat.picker.none"], { query: query.trim() })}</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

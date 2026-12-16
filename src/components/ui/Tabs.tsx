"use client";

import Image from "next/image";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type TabItem = { id: string; label: string; panel: ReactNode; /** A small picture shown beside the label, such as a colour swatch. */ thumbnail?: string };

/**
 * Tabs with every panel already rendered on the server. Only the selected one
 * is shown, so switching is instant and needs no request. Arrow keys, Home and
 * End move between tabs.
 */
export function Tabs({ items, label, className, initial, selected: controlled, onSelect }: { items: TabItem[]; label: string; className?: string; initial?: string; /** With `onSelect`, the caller decides which tab is open. */ selected?: string; onSelect?: (id: string) => void }) {
  const base = useId();
  const [own, setOwn] = useState(items.some((i) => i.id === initial) ? initial : items[0]?.id);
  const selected = controlled ?? own;
  const setSelected = (id: string) => {
    setOwn(id);
    onSelect?.(id);
  };
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  if (items.length === 0) return null;

  const move = (event: KeyboardEvent, index: number) => {
    const last = items.length - 1;
    const next =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    setSelected(items[next].id);
    refs.current[items[next].id]?.focus();
  };

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
        {items.map((item, index) => {
          const on = item.id === selected;
          return (
            <button
              key={item.id}
              ref={(el) => {
                refs.current[item.id] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${item.id}`}
              aria-selected={on}
              aria-controls={`${base}-panel-${item.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setSelected(item.id)}
              onKeyDown={(e) => move(e, index)}
              className={cn(
                "type-body inline-flex min-h-11 items-center gap-2 rounded-control border px-4 py-2 font-medium transition-colors",
                on ? "border-peacock bg-peacock text-ivory" : "border-field-border bg-transparent text-peacock hover:bg-sage",
              )}
            >
              {item.thumbnail ? (
                <Image src={item.thumbnail} alt="" width={28} height={28} className="size-7 rounded-control object-cover" />
              ) : null}
              {item.label}
            </button>
          );
        })}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${base}-panel-${item.id}`}
          aria-labelledby={`${base}-tab-${item.id}`}
          hidden={item.id !== selected}
          className="mt-6"
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}

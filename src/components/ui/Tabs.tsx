"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type TabItem = { id: string; label: string; panel: ReactNode; /** In the "line" variant, shown at the right of the heading row while this tab is open. */ trail?: ReactNode; /** A small picture shown beside the label, such as a colour swatch. */ thumbnail?: string };

/**
 * Tabs with every panel already rendered on the server. Only the selected one
 * is shown, so switching is instant and needs no request. Arrow keys, Home and
 * End move between tabs.
 */
export function Tabs({ items, label, className, initial, selected: controlled, onSelect, variant = "pills", lead, trail, hashes }: { items: TabItem[]; label: string; className?: string; initial?: string; /** "line": underlined tabs in one row with `lead` (a heading) and `trail` (a link). "swatch": round chips with a picture. */ variant?: "pills" | "line" | "swatch"; lead?: ReactNode; trail?: ReactNode; /** With `onSelect`, the caller decides which tab is open. */ selected?: string; onSelect?: (id: string) => void; /** Page anchors that open a tab, such as { "#weaves": "weave" }. Following one of those links, even when already there, selects the tab. */ hashes?: Record<string, string> }) {
  const base = useId();
  const [own, setOwn] = useState(items.some((i) => i.id === initial) ? initial : items[0]?.id);
  const selected = controlled ?? own;
  const setSelected = (id: string) => {
    setOwn(id);
    onSelect?.(id);
  };
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  // A link elsewhere on the page (the hero's buttons) can ask for a tab. A click is watched as well as the
  // address, because following a link to the address already shown changes nothing and fires no event.
  const hashKey = JSON.stringify(hashes ?? {});
  useEffect(() => {
    const map: Record<string, string> = JSON.parse(hashKey);
    if (Object.keys(map).length === 0) return;
    const open = (hash: string | null) => {
      const id = hash ? map[hash] : undefined;
      if (id) {
        setOwn(id);
        onSelectRef.current?.(id);
      }
    };
    const onClick = (e: MouseEvent) => open((e.target as Element).closest?.('a[href^="#"]')?.getAttribute("href") ?? null);
    const onHash = () => open(window.location.hash);
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", onHash);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", onHash);
    };
  }, [hashKey]);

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

  const tabs = (
    <div
      role="tablist"
      aria-label={label}
      className={cn("flex flex-wrap", variant === "line" ? "gap-[25px]" : variant === "swatch" ? "mb-6 gap-3 lg:flex-nowrap lg:overflow-hidden" : "gap-2")}
    >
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
              "inline-flex items-center transition-colors",
              variant === "line" &&
                cn("border-b-2 py-[7px] text-[15px]", on ? "border-peacock font-semibold text-peacock" : "border-transparent text-taupe hover:text-madder"),
              variant === "swatch" &&
                cn("shrink-0 whitespace-nowrap rounded-full border px-[15px] py-[9px] text-[15px] text-peacock", on ? "border-peacock bg-sage" : "border-tobacco/25 hover:bg-sage"),
              variant === "pills" &&
                cn(
                  "type-body min-h-11 gap-2 rounded-control border px-4 py-2 font-medium",
                  on ? "border-peacock bg-peacock text-ivory" : "border-field-border bg-transparent text-peacock hover:bg-sage",
                ),
            )}
          >
            {item.thumbnail ? (
              <Image
                src={item.thumbnail}
                alt=""
                width={28}
                height={28}
                className={cn("object-cover", variant === "swatch" ? "mr-2 size-6 rounded-full" : "size-7 rounded-control")}
              />
            ) : null}
            {item.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={className}>
      {variant === "line" ? (
        <div className="mb-[26px] flex flex-wrap items-center justify-between gap-5">
          {lead}
          {tabs}
          {items.find((i) => i.id === selected)?.trail ?? trail}
        </div>
      ) : (
        tabs
      )}
      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${base}-panel-${item.id}`}
          aria-labelledby={`${base}-tab-${item.id}`}
          hidden={item.id !== selected}
          className={variant === "line" ? undefined : variant === "swatch" ? undefined : "mt-6"}
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}

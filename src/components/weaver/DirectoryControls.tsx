"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

export type DirectoryControlsCopy = {
  search: string;
  placeholder: string;
  state: string;
  allStates: string;
  weave: string;
  allWeaves: string;
  sort: string;
  clear: string;
  view: string;
  grid: string;
  list: string;
};

type Option = { value: string; label: string };
const DEBOUNCE_MS = 300;
const field = "type-body min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/** Search, state, weave, sort and view. Each choice is written to the address, so the page can be shared and Back restores it. */
export function DirectoryControls({
  copy,
  query,
  states,
  weaves,
  sorts,
  sort,
  view,
  filtered,
}: {
  copy: DirectoryControlsCopy;
  query: { q: string; state: string; weave: string };
  states: string[];
  weaves: string[];
  sorts: Option[];
  sort: string;
  view: "grid" | "list";
  filtered: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const search = useSearchParams();
  const [, start] = useTransition();
  const [text, setText] = useState(query.q);
  const [sent, setSent] = useState(query.q);
  const [seen, setSeen] = useState(query.q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // When the address changes by something other than this box (Clear, Back), the box follows it.
  if (query.q !== seen) {
    setSeen(query.q);
    if (query.q !== sent) {
      setText(query.q);
      setSent(query.q);
    }
  }

  const go = (edit: (p: URLSearchParams) => void, replace = false) => {
    const next = new URLSearchParams(search.toString());
    edit(next);
    const qs = next.toString();
    start(() => (replace ? router.replace(qs ? `${path}?${qs}` : path, { scroll: false }) : router.push(qs ? `${path}?${qs}` : path, { scroll: false })));
  };
  const set = (key: string, value: string, empty: string) => go((p) => (value === empty ? p.delete(key) : p.set(key, value)));

  const typed = (value: string) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setSent(value.trim());
      go((p) => (value.trim() ? p.set("q", value.trim()) : p.delete("q")), true);
    }, DEBOUNCE_MS);
  };

  return (
    <div className="grid gap-3 py-5 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input type="search" value={text} onChange={(e) => typed(e.target.value)} aria-label={copy.search} placeholder={copy.placeholder} className={cn(field, "pl-10 placeholder:text-muted")} />
      </div>
      <select aria-label={copy.state} value={query.state} onChange={(e) => set("state", e.target.value, "")} className={field}>
        <option value="">{copy.allStates}</option>
        {states.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <select aria-label={copy.weave} value={query.weave} onChange={(e) => set("weave", e.target.value, "")} className={field}>
        <option value="">{copy.allWeaves}</option>
        {weaves.map((w) => (
          <option key={w} value={w}>
            {w}
          </option>
        ))}
      </select>
      <select aria-label={copy.sort} value={sort} onChange={(e) => set("sort", e.target.value, "name")} className={field}>
        {sorts.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
        <div role="group" aria-label={copy.view} className="flex items-center gap-4">
          {(["grid", "list"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => set("view", v, "grid")}
              className={cn("type-body min-h-11 underline-offset-4", view === v ? "font-semibold text-peacock underline" : "text-muted")}
            >
              {copy[v]}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!filtered}
          onClick={() => {
            if (timer.current) clearTimeout(timer.current);
            setText("");
            setSent("");
            go((p) => ["q", "state", "weave"].forEach((k) => p.delete(k)));
          }}
          className="type-body min-h-11 font-semibold text-peacock underline underline-offset-4 disabled:text-muted disabled:no-underline"
        >
          {copy.clear}
        </button>
      </div>
    </div>
  );
}

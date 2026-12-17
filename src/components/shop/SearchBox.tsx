"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { makeTranslate } from "@/lib/translate";
import type { Suggestion } from "@/modules/storefront/listing";
import { ImageSearchButton } from "./ImageSearch";
import { useListing } from "./ListingShell";

const DEBOUNCE_MS = 250;
const EXAMPLES = ["1", "2", "3"];

/**
 * The listing's one search box: a combobox that suggests pieces while typing.
 * Arrow keys move, Enter chooses, Escape closes. What is searched is kept in
 * the address, beside the filters.
 */
export function SearchBox({ copy }: { copy: Record<string, string> }) {
  const t = makeTranslate(copy);
  const { update, params } = useListing();
  const query = params.get("q") ?? "";
  const [text, setText] = useState(query);
  const [seen, setSeen] = useState(query);
  const [found, setFound] = useState<{ q: string; total: number; items: Suggestion[] } | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const focus = params.get("focus") === "search";

  // A removed chip, Back or an example changes the address; the box follows it.
  if (query !== seen) {
    setSeen(query);
    setText(query);
    setOpen(false);
  }

  useEffect(() => {
    if (focus) input.current?.focus();
  }, [focus]);

  // Asks only after a pause, and drops the answer to anything no longer typed.
  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search/suggest?${new URLSearchParams({ q })}`, { signal: controller.signal });
        if (response.ok) setFound({ q, ...((await response.json()) as { total: number; items: Suggestion[] }) });
      } catch {
        // Aborted or offline: the box still searches on Enter.
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, open]);

  const current = found && found.q === text.trim() ? found : null;
  const items = open ? (current?.items ?? []) : [];

  const search = (value: string) => {
    const q = value.trim();
    setText(q);
    setOpen(false);
    setActive(-1);
    update((next) => {
      next.delete("focus");
      if (q) next.set("q", q);
      else next.delete("q");
    });
  };

  return (
    <div className="mx-auto max-w-3xl">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          search(items[active]?.name ?? text);
        }}
        className="flex flex-wrap items-stretch gap-2"
      >
        <div
          className="relative min-w-0 flex-1 basis-60"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
          }}
        >
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 && items[active] ? `${listId}-${active}` : undefined}
            aria-label={t("label")}
            placeholder={t("placeholder")}
            autoComplete="off"
            maxLength={80}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
              setActive(-1);
              if (!e.target.value && query) search("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && open) {
                e.preventDefault();
                setOpen(false);
                setActive(-1);
              } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length > 0) {
                e.preventDefault();
                setActive((a) => (e.key === "ArrowDown" ? (a + 1) % items.length : a <= 0 ? items.length - 1 : a - 1));
              } else if (e.key === "ArrowDown") {
                setOpen(true);
              }
            }}
            className="type-body min-h-11 w-full rounded-control border border-field-border bg-ivory py-2 pl-10 pr-3 text-ink placeholder:text-muted"
          />
          <ul id={listId} role="listbox" aria-label={t("suggestions")} className={cn("absolute inset-x-0 top-full z-30 mt-1 rounded-panel border border-gold bg-ivory shadow-lg", items.length === 0 && "hidden")}>
            {items.map((item, i) => (
              <li
                key={item.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // Keeps focus in the box, so the list is still there when the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => search(item.name)}
                className={cn("flex cursor-pointer items-center gap-3 px-3 py-2", i === active && "bg-sage")}
              >
                <span className="relative block h-12 w-10 shrink-0 overflow-hidden rounded-control bg-sage">
                  {item.image ? <Image src={item.image.url} srcSet={item.image.srcSet} alt="" fill sizes="40px" className="object-cover" /> : null}
                </span>
                <span className="type-body text-ink">{item.name}</span>
                <span className="type-label ml-auto font-semibold text-ink">{item.price}</span>
              </li>
            ))}
          </ul>
          <p className="sr-only" role="status">
            {open && current ? t("announce", { n: current.total }) : ""}
          </p>
        </div>
        <ImageSearchButton />
        <Button type="submit">{t("submit")}</Button>
      </form>
      <p className="type-label mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-ink">
        <span>{t("try")}</span>
        {EXAMPLES.map((n) => (
          <button key={n} type="button" onClick={() => search(t(`example.${n}`))} className="min-h-9 text-peacock underline underline-offset-4">
            {t(`example.${n}`)}
          </button>
        ))}
      </p>
    </div>
  );
}

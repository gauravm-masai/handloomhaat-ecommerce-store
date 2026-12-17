"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { FAQ_TOPICS, searchFaq, type FaqEntry, type FaqTopic } from "@/modules/content/faq";

const POPULAR = [["track", "popular.track"], ["return", "popular.return"], ["colour", "popular.colour"]] as const;
const noSubscribe = () => () => {};

/**
 * Every answer is in the server's HTML, so the page reads without JavaScript.
 * Search, topics and "expand all" appear once the script has loaded. What is
 * typed stays here: it is never sent, logged or put in the address.
 */
export function FaqBrowser({ entries, copy }: { entries: FaqEntry[]; copy: Record<string, string> }) {
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<FaqTopic | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const heading = useRef<HTMLHeadingElement>(null);

  const t = (key: string) => copy[key] ?? "";
  const names = useMemo(() => Object.fromEntries(FAQ_TOPICS.map((k) => [k, copy[`topic.${k}`] ?? ""])) as Record<FaqTopic, string>, [copy]);
  const hits = searchFaq(entries, query, names);
  const rows = topic ? hits.filter((e) => e.topic === topic) : hits;
  const allOpen = rows.length > 0 && rows.every((e) => open.has(e.id));
  const count = (n: number) => t(n === 1 ? "count.one" : "count.other").replace("{n}", String(n));

  /** A new search looks across every topic. */
  function search(next: string) {
    setQuery(next);
    setTopic(null);
  }

  function popular(id: string, label: string) {
    search(label);
    setOpen(new Set([id]));
    heading.current?.focus();
  }

  function setRow(id: string, isOpen: boolean) {
    setOpen((current) => {
      if (current.has(id) === isOpen) return current;
      const next = new Set(current);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** Opens or closes only what is on show. */
  function setAll() {
    setOpen((current) => {
      const next = new Set(current);
      for (const e of rows) {
        if (allOpen) next.delete(e.id);
        else next.add(e.id);
      }
      return next;
    });
  }

  return (
    <>
      {ready ? (
        <div className="mt-6 text-center">
          <form
            role="search"
            className="mx-auto flex max-w-2xl gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              heading.current?.focus();
            }}
          >
            <input
              type="search"
              value={query}
              onChange={(event) => search(event.target.value)}
              aria-label={t("search.label")}
              placeholder={t("search.placeholder")}
              maxLength={140}
              autoComplete="off"
              className="type-body min-h-11 min-w-0 flex-1 rounded-control border border-field-border bg-ivory px-3"
            />
            <Button type="submit">{t("search.submit")}</Button>
          </form>
          <div className="type-label mt-2 flex flex-wrap items-center justify-center gap-x-4">
            <span>{t("popular")}</span>
            {POPULAR.filter(([id]) => entries.some((e) => e.id === id)).map(([id, key]) => (
              <button key={id} type="button" onClick={() => popular(id, t(key))} className="min-h-11 text-peacock underline underline-offset-4">
                {t(key)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className={cn("mt-8 grid gap-8", ready && "lg:grid-cols-[16rem_1fr]")}>
        {ready ? (
          <aside aria-label={t("topics")} className="flex flex-wrap content-start gap-2 lg:flex-col lg:flex-nowrap">
            {[null, ...FAQ_TOPICS].map((key) => (
              <button
                key={key ?? "all"}
                type="button"
                aria-pressed={topic === key}
                onClick={() => setTopic(key)}
                className={cn(
                  "type-label flex min-h-11 items-center justify-between gap-3 rounded-control border border-sage px-3 text-left lg:w-full",
                  topic === key ? "bg-peacock text-ivory" : "text-peacock",
                )}
              >
                <span>{key ? names[key] : t("topic.all")}</span>
                <span>{key ? hits.filter((e) => e.topic === key).length : hits.length}</span>
              </button>
            ))}
          </aside>
        ) : null}

        <section aria-labelledby="faq-heading" className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-field-border pb-3">
            <div>
              <h2 id="faq-heading" ref={heading} tabIndex={-1} className="type-section scroll-mt-28 text-peacock">
                {topic ? names[topic] : query.trim() ? t("results") : t("topic.all")}
              </h2>
              <p role="status" className="type-label text-muted">
                {count(rows.length)}
              </p>
            </div>
            {ready && rows.length > 0 ? (
              <div className="flex gap-4">
                {query ? (
                  <button type="button" onClick={() => search("")} className="type-label min-h-11 text-peacock underline underline-offset-4">
                    {t("reset")}
                  </button>
                ) : null}
                <button type="button" onClick={setAll} className="type-label min-h-11 text-peacock underline underline-offset-4">
                  {allOpen ? t("collapse") : t("expand")}
                </button>
              </div>
            ) : null}
          </div>

          {rows.map((e) => (
            <details key={e.id} id={`q-${e.id}`} open={open.has(e.id)} onToggle={(event) => setRow(e.id, event.currentTarget.open)} className="border-b border-sage py-3">
              <summary className="type-body min-h-11 cursor-pointer font-semibold text-peacock">{e.question}</summary>
              <p className="type-body measure mt-2">{e.answer}</p>
            </details>
          ))}

          {rows.length === 0 ? (
            <div className="py-6">
              <h3 className="type-section text-peacock">{t("none.title")}</h3>
              <p className="type-body measure mt-2">{t("none.body")}</p>
              <Button className="mt-4" onClick={() => search("")}>
                {t("none.reset")}
              </Button>
            </div>
          ) : null}

          <div className="mt-8 rounded-panel bg-parchment p-6">
            <h2 className="type-section text-peacock">{t("support.title")}</h2>
            <p className="type-body measure mt-2">{t("support.body")}</p>
            <ButtonLink href="/help" className="mt-4">
              {t("support.cta")}
            </ButtonLink>
          </div>
        </section>
      </div>
    </>
  );
}

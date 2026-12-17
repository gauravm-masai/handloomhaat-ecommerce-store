"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { QuickView, type QuickViewCopy } from "@/components/shop/QuickView";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ProductCard } from "@/components/ui/ProductCard";
import { cn } from "@/lib/cn";
import { makeTranslate } from "@/lib/translate";
import { useRecent } from "./RecentProvider";
import { useRecentCards } from "./useRecentCards";

type Props = { copy: Record<string, string>; quick: QuickViewCopy; shopHref: string; initialCategory: string };
type Notice = { owner: string; text: string; undo?: { id: string; at: number } };

const chip = (on: boolean) =>
  cn(
    "type-body inline-flex min-h-11 items-center justify-center rounded-control border px-4 font-medium",
    on ? "border-peacock bg-peacock text-ivory" : "border-field-border text-ink hover:bg-sage",
  );

export function RecentView({ copy, quick, shopHref, initialCategory }: Props) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const { owner, ids, remove, restore, clear } = useRecent();
  const { cards, loading, failed, retry } = useRecentCards();
  const [category, setCategory] = useState(initialCategory);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirming, setConfirming] = useState(false);
  const grid = useRef<HTMLUListElement>(null);
  const empty = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  /** Where focus goes once the pressed control is gone: a card's place, or the empty state. */
  const focusAt = useRef<number | null>(null);
  const titleId = useId();

  const categories = [...new Set(cards.flatMap((c) => (c.category ? [c.category] : [])))];
  // A category that has just emptied falls back to All.
  const active = categories.includes(category) ? category : "";
  const rows = cards.filter((c) => !active || c.category === active);
  const shown = notice?.owner === owner ? notice : null;

  useEffect(() => {
    if (focusAt.current === null) return;
    const buttons = grid.current?.querySelectorAll<HTMLElement>("[data-remove]");
    const next = buttons?.[Math.min(focusAt.current, buttons.length - 1)] ?? empty.current?.querySelector<HTMLElement>("a");
    focusAt.current = null;
    next?.focus();
  }, [ids]);

  useEffect(() => {
    if (confirming && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [confirming]);

  // The filter lives in the address too, so coming back from a product keeps it.
  function choose(next: string) {
    setCategory(next);
    window.history.replaceState(null, "", next ? `?category=${encodeURIComponent(next)}` : window.location.pathname);
  }

  function removeOne(id: string, name: string, index: number) {
    setNotice({ owner, text: t("removed", { name }), undo: { id, at: ids?.indexOf(id) ?? 0 } });
    focusAt.current = index;
    remove(id);
  }

  function clearAll() {
    setConfirming(false);
    setNotice({ owner, text: t("cleared") });
    focusAt.current = 0;
    clear();
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-page-title text-peacock">{t("title")}</h1>
        {cards.length > 0 ? (
          <button ref={trigger} type="button" onClick={() => setConfirming(true)} className="type-body min-h-11 font-semibold text-madder underline underline-offset-4">
            {t("clear")}
          </button>
        ) : null}
      </div>
      <p className="type-body measure mt-2">{t("intro")}</p>

      <div role="status" className="type-body mt-4 flex flex-wrap items-center gap-x-4 rounded-panel bg-sage px-3 empty:hidden">
        {shown ? (
          <>
            <span className="py-3">{shown.text}</span>
            {shown.undo ? (
              <button
                type="button"
                onClick={() => {
                  if (!shown.undo) return;
                  restore(shown.undo.id, shown.undo.at);
                  setNotice({ owner, text: t("restored") });
                }}
                className="min-h-11 font-semibold text-peacock underline underline-offset-4"
              >
                {t("undo")}
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      {failed ? (
        <div role="alert" className="mt-6 rounded-panel bg-parchment p-6">
          <h2 className="type-section text-peacock">{t("error.heading")}</h2>
          <p className="type-body measure mt-2">{t("error.body")}</p>
          <Button className="mt-4" onClick={retry}>
            {t("error.retry")}
          </Button>
        </div>
      ) : null}

      {loading ? (
        <p role="status" className="type-body mt-8 text-muted">
          {t("loading")}
        </p>
      ) : cards.length === 0 ? (
        failed ? null : (
          <div ref={empty} className="mt-8 rounded-panel bg-parchment p-8 text-center">
            <h2 className="type-section text-peacock">{t("empty.heading")}</h2>
            <p className="type-body measure mx-auto mt-3">{t("empty.body")}</p>
            <ButtonLink href={shopHref} className="mt-6">
              {t("empty.cta")}
            </ButtonLink>
          </div>
        )
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-y border-gold py-3">
            <div role="group" aria-label={t("filter.label")} className="flex flex-wrap gap-2">
              {["", ...categories].map((c) => (
                <button key={c} type="button" aria-pressed={c === active} onClick={() => choose(c)} className={chip(c === active)}>
                  {c || t("filter.all")} · {c ? cards.filter((card) => card.category === c).length : cards.length}
                </button>
              ))}
            </div>
            <p className="type-label text-muted">{t("order")}</p>
          </div>
          <ul ref={grid} className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
            {rows.map((card, index) => (
              <li key={card.id}>
                <ProductCard
                  product={card}
                  fromLabel={t("from")}
                  action={
                    <>
                      <QuickView card={card} copy={quick} />
                      <button
                        type="button"
                        data-remove
                        aria-label={t("remove.aria", { name: card.name })}
                        title={t("remove.aria", { name: card.name })}
                        onClick={() => removeOne(card.id, card.name, index)}
                        className="absolute left-2 top-2 grid size-11 place-items-center rounded-full bg-ivory text-peacock hover:bg-sage"
                      >
                        <Icon name="close" width={20} height={20} />
                      </button>
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        </>
      )}

      {confirming ? (
        <dialog
          ref={dialog}
          aria-labelledby={titleId}
          onClose={() => {
            setConfirming(false);
            trigger.current?.focus();
          }}
          className="m-auto w-[min(32rem,94vw)] rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60"
        >
          <h2 id={titleId} className="type-section text-peacock">
            {t("clear.heading")}
          </h2>
          <p className="type-body mt-3">{t(cards.length === 1 ? "clear.body.one" : "clear.body.other", { n: cards.length })}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => dialog.current?.close()}>
              {t("clear.cancel")}
            </Button>
            <Button onClick={clearAll}>{t("clear.confirm")}</Button>
          </div>
        </dialog>
      ) : null}
    </>
  );
}

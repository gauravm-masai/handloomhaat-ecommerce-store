"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { makeTranslate, type Translate } from "@/lib/translate";
import { moveSavedToBag, removeFromWishlist } from "@/modules/wishlist/actions";
import type { WishlistEntry } from "@/modules/wishlist/service";
import { useRecent } from "@/components/recent/RecentProvider";
import { useWishlist } from "./WishlistProvider";

type Saved = Extract<WishlistEntry, { hidden: false }>;
type Sort = "recent" | "low" | "high";

const chip = (on: boolean) =>
  cn(
    "type-body inline-flex min-h-11 items-center justify-center rounded-control border px-4 font-medium",
    on ? "border-peacock bg-peacock text-ivory" : "border-field-border text-ink hover:bg-sage",
  );
const selectClass = "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/** Category, then the price order asked for. Entries with no details sit at the end. */
function arrange(entries: WishlistEntry[], category: string, sort: Sort) {
  const rows = entries.filter((e) => !category || (!e.hidden && e.category === category));
  if (sort === "recent") return rows;
  const way = sort === "low" ? 1 : -1;
  return [...rows].sort((a, b) => (a.hidden || b.hidden ? Number(a.hidden) - Number(b.hidden) : (a.unitPaise - b.unitPaise) * way));
}

/** The list. Filter and sort stay on the page, so opening and closing a piece keeps them and the scroll position. */
export function WishlistView({ entries, copy, shopHref }: { entries: WishlistEntry[]; copy: Record<string, string>; shopHref: string }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const { announce } = useWishlist();
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [moved, setMoved] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const focusAt = useRef<number | null>(null);

  const categories = [...new Set(entries.flatMap((e) => (e.hidden || !e.category ? [] : [e.category])))];
  const active = categories.includes(category) ? category : "";
  const rows = arrange(entries, active, sort);
  const open = entries.find((e): e is Saved => !e.hidden && e.id === openId) ?? null;

  // After a removal the pressed button is gone: go to the piece now in its place, or the title.
  useEffect(() => {
    if (focusAt.current === null) return;
    const buttons = grid.current?.querySelectorAll<HTMLElement>("[data-remove]");
    const next = buttons?.[Math.min(focusAt.current, buttons.length - 1)];
    focusAt.current = null;
    (next ?? heading.current)?.focus();
  }, [entries]);

  function remove(entry: WishlistEntry, index: number) {
    setMoved("");
    start(async () => {
      try {
        const result = await removeFromWishlist({ id: entry.id });
        if (result.ok) {
          focusAt.current = index;
          announce({ text: t("removed", { name: entry.hidden ? t("hidden.name") : entry.name }), undo: result.removed });
        } else announce({ text: t("error.update"), error: true });
      } catch {
        announce({ text: t("error.update"), error: true });
      }
    });
  }

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="type-page-title text-peacock outline-none">
        {t("title")}
        {entries.length > 0 ? <span className="type-body ml-3 font-normal text-muted">{t(entries.length === 1 ? "count.one" : "count.other", { n: entries.length })}</span> : null}
      </h1>
      <p className="type-body measure mt-2">{t("intro")}</p>

      <div role="status" className="type-body mt-4 flex flex-wrap items-center gap-x-4 rounded-panel bg-sage p-3 empty:hidden">
        {moved ? (
          <>
            <span>{t("moved", { name: moved })}</span>
            <Link href="/cart" className="min-h-11 content-center font-semibold text-peacock underline underline-offset-4">
              {t("moved.view")}
            </Link>
          </>
        ) : null}
      </div>

      {entries.length === 0 ? (
        <div className="mt-8 rounded-panel bg-parchment p-8 text-center">
          <h2 className="type-section text-peacock">{t("empty.heading")}</h2>
          <p className="type-body measure mx-auto mt-3">{t("empty.body")}</p>
          <ButtonLink href={shopHref} className="mt-6">
            {t("empty.cta")}
          </ButtonLink>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label={t("filter.label")} className="flex flex-wrap gap-2">
              {["", ...categories].map((c) => (
                <button key={c} type="button" aria-pressed={c === active} onClick={() => setCategory(c)} className={chip(c === active)}>
                  {c || t("filter.all")} · {c ? entries.filter((e) => !e.hidden && e.category === c).length : entries.length}
                </button>
              ))}
            </div>
            <label className="type-label flex items-center gap-2 font-medium">
              {t("sort.label")}
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={selectClass}>
                <option value="recent">{t("sort.recent")}</option>
                <option value="low">{t("sort.low")}</option>
                <option value="high">{t("sort.high")}</option>
              </select>
            </label>
          </div>

          <ul ref={grid} aria-busy={pending || undefined} className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
            {rows.map((entry, index) => {
              const name = entry.hidden ? t("hidden.name") : entry.name;
              return (
                <li key={entry.id} className="flex flex-col gap-2">
                  <div className="relative">
                    <div className="relative aspect-[4/5] overflow-hidden rounded-panel bg-sage">
                      {!entry.hidden && entry.image ? (
                        <Image src={entry.image.url} srcSet={entry.image.srcSet} alt={entry.image.alt} fill sizes="(min-width: 1024px) 22vw, 46vw" className="object-cover" />
                      ) : null}
                    </div>
                    <button
                      type="button"
                      data-remove
                      aria-pressed
                      aria-label={t("remove.aria", { name })}
                      disabled={pending}
                      onClick={() => remove(entry, index)}
                      className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-ivory text-peacock hover:bg-sage"
                    >
                      <Icon name="wishlist" width={22} height={22} fill="currentColor" />
                    </button>
                  </div>
                  {entry.hidden ? (
                    <>
                      <h2 className="type-body font-semibold">{name}</h2>
                      <p className="type-label text-muted">{t("hidden.body")}</p>
                    </>
                  ) : (
                    <>
                      <p className="type-label text-muted">{[entry.weave, entry.state].filter(Boolean).join(" · ")}</p>
                      <h2 className="type-body font-semibold">
                        <Link href={entry.href} className="text-ink no-underline hover:underline">
                          {entry.name}
                        </Link>
                      </h2>
                      <Details entry={entry} t={t} />
                      <p className="type-body font-semibold tabular-nums">
                        {entry.priceFrom ? `${t("from")} ` : ""}
                        {formatInr(entry.unitPaise)}
                      </p>
                      {entry.unavailable ? (
                        <p className="type-label font-medium text-error">{t("unavailable")}</p>
                      ) : entry.wasPaise !== null ? (
                        <p className="type-label font-medium text-madder">{t("priceChanged", { was: formatInr(entry.wasPaise), now: formatInr(entry.unitPaise) })}</p>
                      ) : null}
                      <button type="button" onClick={() => setOpenId(entry.id)} aria-label={t("open.aria", { name: entry.name })} className={buttonClasses("secondary", "mt-auto w-full")}>
                        {t("open")}
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {open ? (
        <Piece
          key={open.id}
          entry={open}
          t={t}
          onClose={() => setOpenId(null)}
          onMoved={() => {
            setOpenId(null);
            setMoved(open.name);
            heading.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

function Details({ entry, t }: { entry: Saved; t: Translate }) {
  return (
    <ul className="type-label flex flex-col gap-0.5 text-muted">
      <li>{[entry.fabric, entry.colour].filter(Boolean).join(" · ")}</li>
      {entry.size ? <li>{t("line.size", { value: entry.size })}</li> : null}
      {entry.stitching ? <li>{t("line.stitching", { details: entry.stitching })}</li> : null}
      {entry.customColour ? <li>{t("line.custom", { colour: entry.customColour })}</li> : null}
      {entry.quantity > 1 ? <li>{t("line.quantity", { n: entry.quantity })}</li> : null}
    </ul>
  );
}

/** One piece in a dialog: choose what is still open, see the total and move it to the bag. Nothing is chosen for the shopper. */
function Piece({ entry, t, onClose, onMoved }: { entry: Saved; t: Translate; onClose: () => void; onMoved: () => void }) {
  const { choices } = entry;
  const colours = [...new Set(choices.map((c) => c.colour))];
  const [colour, setColour] = useState(colours.length === 1 ? colours[0] : "");
  const sizesOf = (name: string) => [...new Set(choices.filter((c) => c.colour === name).map((c) => c.size))];
  const sizes = sizesOf(colour);
  const [size, setSize] = useState(sizes.length === 1 ? sizes[0] : "");
  const [error, setError] = useState("");
  /** A price the server reported that differs from the one on screen: it must be confirmed. */
  const [revised, setRevised] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const chosen = choices.find((c) => c.colour === colour && c.size === size);
  const unit = revised ?? chosen?.unitPaise ?? entry.unitPaise;

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  const { record } = useRecent();
  useEffect(() => record(entry.productId), [record, entry.productId]);

  function chooseColour(next: string) {
    const only = sizesOf(next);
    setColour(next);
    setSize(only.length === 1 ? only[0] : "");
    setRevised(null);
    setError("");
  }

  function move() {
    if (!chosen) {
      setError(t(colour ? "choose.size" : "choose.colour"));
      return;
    }
    setError("");
    start(async () => {
      try {
        const result = await moveSavedToBag({ id: entry.id, sku: chosen.sku, expectedPaise: unit });
        if (result.ok) onMoved();
        else if (result.reason === "price" && "unitPaise" in result) {
          setRevised(result.unitPaise);
          setError(t("price.confirm", { price: formatInr(result.unitPaise) }));
        } else setError(t(result.reason === "limit" ? "error.limit" : "error.move"));
      } catch {
        setError(t("error.move"));
      }
    });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[90dvh] w-[min(52rem,94vw)] overflow-y-auto rounded-panel bg-ivory p-0 text-ink backdrop:bg-peacock/60"
    >
      <div className="relative grid gap-6 p-4 sm:p-6 md:grid-cols-[45%_1fr]">
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t("close")} className="absolute right-2 top-2 z-10 grid size-11 place-items-center rounded-full bg-ivory text-2xl text-peacock hover:bg-sage">
          <span aria-hidden="true">×</span>
        </button>
        <div className="relative aspect-[4/5] overflow-hidden rounded-panel bg-sage">
          {entry.image ? <Image src={entry.image.url} srcSet={entry.image.srcSet} alt={entry.image.alt} fill sizes="(min-width: 768px) 24rem, 90vw" className="object-cover" /> : null}
        </div>
        <div className="flex flex-col gap-3 self-center pr-8">
          <p className="type-label font-semibold uppercase tracking-wider text-madder">{[entry.weave, entry.state].filter(Boolean).join(" · ")}</p>
          <h2 id={titleId} className="type-section text-peacock">
            {entry.name}
          </h2>
          {entry.maker ? (
            <p className="type-label">
              <Link href={entry.maker.href} className="text-muted underline">
                {t("maker", { maker: entry.maker.name })}
              </Link>
            </p>
          ) : null}
          <Details entry={entry} t={t} />
          {entry.description ? <p className="type-body measure">{entry.description}</p> : null}
          {colours.length > 1 ? (
            <div role="group" aria-label={t("colour")} className="flex flex-wrap gap-2">
              {colours.map((c) => (
                <button key={c} type="button" aria-pressed={c === colour} onClick={() => chooseColour(c)} className={chip(c === colour)}>
                  {c}
                </button>
              ))}
            </div>
          ) : null}
          {!entry.size && sizes.some(Boolean) ? (
            <div role="group" aria-label={t("size")} className="flex flex-wrap gap-2">
              {sizes.map((s) => (
                <button key={s} type="button" aria-pressed={s === size} onClick={() => (setSize(s), setRevised(null), setError(""))} className={chip(s === size)}>
                  {s}
                </button>
              ))}
            </div>
          ) : null}
          <p className="type-price text-ink" aria-live="polite">
            {!chosen && entry.priceFrom ? `${t("from")} ` : ""}
            {formatInr(unit * entry.quantity)}
          </p>
          <p role="alert" className="type-body font-medium text-error empty:hidden">
            {entry.unavailable ? t("unavailable") : error}
          </p>
          <Button onClick={move} disabled={entry.unavailable} pending={pending}>
            {t(revised === null ? "move" : "move.confirm")}
          </Button>
          <Link href={entry.href} className="type-body min-h-11 content-center font-medium text-peacock underline underline-offset-4">
            {t(entry.customisable && !entry.stitching && !entry.customColour ? "customise" : "full")}
          </Link>
        </div>
      </div>
    </dialog>
  );
}

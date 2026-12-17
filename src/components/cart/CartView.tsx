"use client";

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { makeTranslate } from "@/lib/translate";
import { acceptNewPrices, changeQuantity, removeFromBag, undoBagChange, type CartActionResult } from "@/modules/cart/actions";
import type { CartView as Cart, CartLineView } from "@/modules/cart/service";
import type { BenefitView } from "@/modules/checkout/contracts";
import type { PricingPolicy } from "@/modules/pricing/quote";
import { moveBagLineToWishlist } from "@/modules/wishlist/actions";
import { EditDialog } from "./EditDialog";

/**
 * The bag. Every price and date here arrived from the server; this component only
 * asks for a change and shows the bag the server sends back. Nothing is added up here.
 */
export function CartView({
  cart,
  copy,
  max,
  shopHref,
  policy,
  benefits,
}: {
  cart: Cart;
  /** What the server says the bag costs after automatic offers; null when it could not be priced. */
  benefits: BenefitView | null;
  policy: PricingPolicy;
  /** The page's strings, as one flat object. */
  copy: Record<string, string>;
  max: number;
  shopHref: string;
}) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [movedToWishlist, setMovedToWishlist] = useState(false);
  /** The last removal or save-for-later, kept until the next change so Undo can put it back. */
  const [undo, setUndo] = useState<{ line: CartLineView; fromSaved: boolean } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  /** Re-read the bag from the server: another tab or the catalogue may have changed it. */
  const reconcile = useCallback(() => router.refresh(), [router]);

  // Come back to this tab, or the connection returns: fetch the real bag again, at most every few seconds.
  // An open Edit dialog keeps what was typed; only the bag behind it is refreshed.
  const last = useRef(0);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "hidden" || Date.now() - last.current < 5000) return;
      last.current = Date.now();
      reconcile();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reconcile]);

  /** The bag moved on since this screen was drawn: say so, show the real bag, change nothing. */
  function stale() {
    setUndo(null);
    setMessage("");
    setError(t("stale"));
    reconcile();
  }

  function run(
    lineId: string,
    action: () => Promise<CartActionResult | Awaited<ReturnType<typeof moveBagLineToWishlist>>>,
    done: string,
    removed?: { line: CartLineView; fromSaved: boolean },
  ) {
    setBusyId(lineId);
    setError("");
    setMessage("");
    setMovedToWishlist(false);
    setUndo(null);
    start(async () => {
      let result: Awaited<ReturnType<typeof action>>;
      try {
        result = await action();
      } catch {
        // Offline or the server did not answer: the bag on screen is unchanged, so say so and let them retry.
        setBusyId(null);
        setError(t("error.update"));
        return;
      }
      setBusyId(null);
      if (result.ok) {
        setMessage(done);
        if (removed) setUndo(removed);
        // The removed line's button is gone, so focus would be lost; the title is the next stop.
        if (removed) heading.current?.focus();
      } else if (result.reason === "stale") stale();
      else if (result.reason === "signin") router.push("/login?next=/cart");
      else if (result.reason === "limit") setError(t("qty.max", { max }));
      else if (result.reason === "not_found") setError(t("error.gone"));
      else setError(t("error.update"));
    });
  }

  const setQty = (line: CartLineView, quantity: number) =>
    run(line.id, () => changeQuantity({ lineId: line.id, quantity, expectedVersion: cart.version }), t("updated"));
  const remove = (line: CartLineView) =>
    run(line.id, () => removeFromBag({ lineId: line.id, expectedVersion: cart.version }), t("removed", { name: line.name }), { line, fromSaved: false });

  const save = (line: CartLineView) =>
    run(
      line.id,
      async () => {
        const result = await moveBagLineToWishlist({ lineId: line.id, expectedVersion: cart.version });
        if (result.ok) setMovedToWishlist(true);
        return result;
      },
      t("saved.status", { name: line.name }),
      { line, fromSaved: true },
    );

  function undoLast() {
    if (!undo) return;
    const { line, fromSaved } = undo;
    setError("");
    setMessage("");
    setUndo(null);
    setMovedToWishlist(false);
    start(async () => {
      try {
        const result = await undoBagChange({ ...line.snapshot, fromSaved, expectedVersion: cart.version });
        if (result.ok) setMessage(t("undo.done", { name: line.name }));
        else if (result.reason === "stale") stale();
        else setError(result.reason === "limit" ? t("qty.max", { max }) : result.reason === "unavailable" ? t("error.gone") : t("error.update"));
      } catch {
        setError(t("error.update"));
      }
    });
  }

  function acceptPrices() {
    setError("");
    setMessage("");
    start(async () => {
      try {
        const result = await acceptNewPrices({ expectedVersion: cart.version });
        if (result.ok) setMessage(t("review.done"));
        else if (result.reason === "stale") stale();
        else setError(t("error.update"));
      } catch {
        setError(t("error.update"));
      }
    });
  }

  const editLine = cart.lines.find((l) => l.id === editing) ?? null;

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="type-page-title text-peacock outline-none">
        {t("title")}
        {cart.units > 0 ? <span className="type-body ml-3 font-normal text-muted">{t(cart.units === 1 ? "count.one" : "count.other", { n: cart.units })}</span> : null}
      </h1>

      <div role="status" className="type-body mt-2 empty:hidden">
        {message}
        {movedToWishlist ? (
          <Link href="/account/wishlist" className="ml-3 font-semibold text-peacock underline underline-offset-4">
            {t("moved.view")}
          </Link>
        ) : null}
        {undo ? (
          <button type="button" onClick={undoLast} className="ml-3 min-h-11 font-semibold text-peacock underline underline-offset-4">
            {t("undo")}
          </button>
        ) : null}
      </div>
      <div role="alert" className="type-body mt-2 font-medium text-error empty:hidden">
        {error}
      </div>

      {cart.needsReview ? (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-madder bg-parchment p-4">
          <div>
            <p className="type-body font-semibold text-madder">{t("review.heading")}</p>
            <p className="type-label mt-1">{t("review.body")}</p>
          </div>
          <Button variant="secondary" onClick={acceptPrices} pending={pending && busyId === null}>
            {t("review.accept")}
          </Button>
        </div>
      ) : null}

      {cart.lines.length === 0 ? (
        <div className="mt-8 rounded-panel bg-parchment p-8 text-center">
          <h2 className="type-section text-peacock">{t("empty.heading")}</h2>
          <p className="type-body measure mx-auto mt-3">{t("empty.body")}</p>
          <Link href={shopHref} className="type-body mt-6 inline-flex min-h-11 items-center rounded-control border border-peacock bg-peacock px-6 font-semibold text-ivory no-underline hover:bg-tobacco">
            {t("empty.cta")}
          </Link>
          <ul className="type-body mt-6 flex flex-wrap justify-center gap-x-6">
            <li>
              <Link href="/account/wishlist" className="inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4">
                {t("moved.view")}
              </Link>
            </li>
            <li>
              <Link href="/stylist" className="inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4">
                {t("empty.stylist")}
              </Link>
            </li>
            <li>
              <Link href="/help" className="inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4">
                {t("help.cta")}
              </Link>
            </li>
          </ul>
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start xl:grid-cols-[1fr_24rem]">
          <div>
          <ul className="flex flex-col divide-y divide-sage border-y border-sage">
            {cart.lines.map((line) => (
              <Line key={line.id} line={line} t={t} max={max} working={pending && busyId === line.id} onQuantity={setQty} onRemove={remove} onSave={save} onEdit={(l) => setEditing(l.id)} />
            ))}
          </ul>
          <details className="type-body mt-4">
            <summary className="min-h-11 cursor-pointer content-center font-medium text-peacock">{t("help.summary")}</summary>
            <p className="measure pb-2 pt-1">{t("help.body")}</p>
            <Link href="/help" className="inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4">
              {t("help.cta")}
            </Link>
          </details>
          </div>

          <aside aria-labelledby="bag-summary" className="rounded-panel bg-parchment p-5 lg:sticky lg:top-24">
            <h2 id="bag-summary" className="type-section text-peacock">
              {t("summary.heading")}
            </h2>
            <dl className="type-body mt-4 flex flex-col gap-2">
              <Row label={t("summary.products", { n: cart.units })} value={formatInr(cart.productsPaise)} />
              {cart.stitchingPaise > 0 ? <Row label={t("summary.stitching")} value={formatInr(cart.stitchingPaise)} /> : null}
              {cart.customColourPaise > 0 ? <Row label={t("summary.colour")} value={formatInr(cart.customColourPaise)} /> : null}
              {benefits && benefits.discountPaise > 0 ? (
                <Row
                  label={benefits.winner ? t("summary.discount", { name: benefits.winner.name }) : t("summary.discountAuto")}
                  value={`−${formatInr(benefits.discountPaise)}`}
                />
              ) : null}
              <Row label={t("summary.delivery")} value={t("summary.free")} />
              {benefits ? (
                <Row label={t("summary.payable")} value={formatInr(benefits.payablePaise)} strong />
              ) : (
                <Row label={t("summary.total")} value={formatInr(cart.subtotalPaise)} strong />
              )}
            </dl>
            {benefits && benefits.discountPaise > 0 ? <p className="type-label mt-3 font-medium text-peacock">{t("summary.saved", { amount: formatInr(benefits.discountPaise) })}</p> : null}
            <p className="type-label mt-3 text-muted">{benefits ? t("summary.gst", { tax: formatInr(benefits.taxPaise) }) : t("summary.tax")}</p>
            <p className="type-label mt-1 text-muted">{benefits ? t("summary.offersLater") : t("summary.offers")}</p>
            {cart.deliveryLabel ? <p className="type-label mt-1 text-muted">{t("summary.date", { date: cart.deliveryLabel })}</p> : null}
            {cart.blocked || cart.needsReview ? (
              <>
                <Button disabled aria-describedby="bag-checkout-note" className="mt-5 w-full">
                  {t("checkout")}
                </Button>
                <p id="bag-checkout-note" className="type-label mt-2 font-medium text-error">
                  {t(cart.blocked ? "checkout.blocked" : "review.note")}
                </p>
              </>
            ) : (
              <ButtonLink href="/checkout" className="mt-5 w-full">
                {t("checkout")}
              </ButtonLink>
            )}
            <Link href={shopHref} className="type-body mt-4 inline-block font-medium text-peacock underline underline-offset-4">
              {t("continue")}
            </Link>
            <Link href="/stylist" className="type-body mt-3 block font-medium text-peacock underline underline-offset-4">
              {t("stylist")}
            </Link>
          </aside>
        </div>
      )}

      {editLine ? (
        <EditDialog
          key={editLine.id}
          line={editLine}
          policy={policy}
          version={cart.version}
          t={t}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setError("");
            setMessage(t("updated"));
          }}
          onStale={reconcile}
        />
      ) : null}
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "border-t border-gold pt-2 font-semibold")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function Line({
  line,
  t,
  max,
  working,
  onQuantity,
  onRemove,
  onSave,
  onEdit,
}: {
  line: CartLineView;
  t: ReturnType<typeof makeTranslate>;
  max: number;
  working: boolean;
  onQuantity: (line: CartLineView, quantity: number) => void;
  onRemove: (line: CartLineView) => void;
  onSave: (line: CartLineView) => void;
  onEdit: (line: CartLineView) => void;
}) {
  const step = "grid size-11 place-items-center rounded-control border border-field-border text-ink hover:bg-sage disabled:cursor-not-allowed disabled:opacity-60";
  return (
    <li aria-busy={working || undefined} className={cn("grid grid-cols-[6.5rem_1fr] gap-4 py-5 sm:grid-cols-[8rem_1fr]", working && "opacity-70")}>
      <Link href={line.href} aria-hidden tabIndex={-1} className="relative block aspect-[4/5] overflow-hidden rounded-panel bg-sage">
        {line.image ? <Image src={line.image.url} srcSet={line.image.srcSet} alt="" fill sizes="(min-width: 640px) 8rem, 6.5rem" className="object-cover" /> : null}
      </Link>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            {line.origin ? <p className="type-label font-semibold uppercase tracking-wider text-madder">{line.origin}</p> : null}
            <h2 className="type-body font-semibold">
              <Link href={line.href} className="text-ink no-underline hover:underline">
                {line.name}
              </Link>
            </h2>
            {line.maker ? (
              <p className="type-label text-muted">
                <Link href={line.maker.href} className="text-muted underline">
                  {t("line.maker", { maker: line.maker.name })}
                </Link>
              </p>
            ) : null}
          </div>
          <p className="type-body font-semibold tabular-nums">{formatInr(line.totalPaise)}</p>
        </div>

        <ul className="type-label flex flex-col gap-0.5 text-muted">
          {line.colour || line.fabric ? <li>{[line.fabric, line.colour].filter(Boolean).join(" · ")}</li> : null}
          {line.size ? <li>{t("line.size", { value: line.size })}</li> : null}
          {line.stitching ? <li>{t("line.stitching", { details: line.stitching })}</li> : null}
          {line.stitchingPaise > 0 ? <li>{t("line.stitchFee", { price: formatInr(line.stitchingPaise) })}</li> : null}
          {line.customColourPaise > 0 ? <li>{t("line.colourFee", { price: formatInr(line.customColourPaise) })}</li> : null}
          {line.quantity > 1 || line.stitchingPaise > 0 || line.customColourPaise > 0 ? <li>{t("line.base", { n: line.quantity, price: formatInr(line.basePaise) })}</li> : null}
          {line.customColour ? <li>{t("line.custom", { colour: line.customColour })}</li> : null}
          {line.measured ? <li>{t("line.measured")}</li> : null}
          {!line.unavailable ? (
            <li>
              {t("line.delivery", { date: line.deliveryLabel })}
              {line.madeToOrder ? ` · ${t("line.made")}` : ""}
            </li>
          ) : null}
        </ul>

        {line.unavailable ? (
          <p className="type-label font-medium text-error">{t("line.unavailable")}</p>
        ) : line.priceChange ? (
          <p className="type-label font-medium text-madder">
            {t("line.priceChanged", { was: formatInr(line.priceChange.wasPaise), now: formatInr(line.priceChange.nowPaise) })}
          </p>
        ) : null}

        <div className="mt-1 flex flex-wrap items-center gap-4">
          <div role="group" aria-label={t("qty.label")} className="flex items-center gap-1">
            <button type="button" className={step} aria-label={t("qty.less", { name: line.name })} disabled={working || line.quantity <= 1} onClick={() => onQuantity(line, line.quantity - 1)}>
              <span aria-hidden="true">−</span>
            </button>
            <span className="type-body min-w-8 text-center font-semibold tabular-nums" aria-live="polite">
              {line.quantity}
            </span>
            <button type="button" className={step} aria-label={t("qty.more", { name: line.name })} disabled={working || line.quantity >= max} onClick={() => onQuantity(line, line.quantity + 1)}>
              <span aria-hidden="true">+</span>
            </button>
          </div>
          {line.edit ? (
            <button
              type="button"
              disabled={working}
              aria-label={t("line.edit.aria", { name: line.name })}
              onClick={() => onEdit(line)}
              className="type-body min-h-11 font-medium text-peacock underline underline-offset-4 disabled:opacity-60"
            >
              {t("line.edit")}
            </button>
          ) : null}
          <button
            type="button"
            disabled={working}
            aria-label={t("save.aria", { name: line.name })}
            onClick={() => onSave(line)}
            className="type-body min-h-11 font-medium text-peacock underline underline-offset-4 disabled:opacity-60"
          >
            {t("save")}
          </button>
          <button
            type="button"
            disabled={working}
            aria-label={t("remove.aria", { name: line.name })}
            onClick={() => onRemove(line)}
            className="type-body min-h-11 font-medium text-peacock underline underline-offset-4 disabled:opacity-60"
          >
            {t("remove")}
          </button>
        </div>
      </div>
    </li>
  );
}

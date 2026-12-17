"use client";

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { makeTranslate } from "@/lib/translate";
import { changeQuantity, removeFromBag, type CartActionResult } from "@/modules/cart/actions";
import type { CartView as Cart, CartLineView } from "@/modules/cart/service";
import { moveBagLineToWishlist } from "@/modules/wishlist/actions";

/**
 * The bag. Every price and date here arrived from the server; this component only
 * asks for a change and shows the bag the server sends back. Nothing is added up here.
 */
export function CartView({
  cart,
  copy,
  max,
  shopHref,
}: {
  cart: Cart;
  /** The page's strings, as one flat object. */
  copy: Record<string, string>;
  max: number;
  shopHref: string;
}) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [movedToWishlist, setMovedToWishlist] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  function run(lineId: string, action: () => Promise<CartActionResult | Awaited<ReturnType<typeof moveBagLineToWishlist>>>, done: string, removed = false) {
    setBusyId(lineId);
    setError("");
    setMessage("");
    setMovedToWishlist(false);
    start(async () => {
      const result = await action();
      setBusyId(null);
      if (result.ok) {
        setMessage(done);
        // The removed line's button is gone, so focus would be lost; the title is the next stop.
        if (removed) heading.current?.focus();
      } else if (result.reason === "limit") setError(t("qty.max", { max }));
      else if (result.reason === "not_found") setError(t("error.gone"));
      else setError(t("error.update"));
    });
  }

  const setQty = (line: CartLineView, quantity: number) =>
    run(line.id, () => changeQuantity({ lineId: line.id, quantity }), t("updated"));
  const remove = (line: CartLineView) =>
    run(line.id, () => removeFromBag({ lineId: line.id }), t("removed", { name: line.name }), true);

  const save = (line: CartLineView) =>
    run(
      line.id,
      async () => {
        const result = await moveBagLineToWishlist({ lineId: line.id });
        if (result.ok) setMovedToWishlist(true);
        return result;
      },
      t("moved", { name: line.name }),
      true,
    );

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="type-page-title text-peacock outline-none">
        {t("title")}
        {cart.units > 0 ? <span className="type-body ml-3 font-normal text-muted">{t(cart.units === 1 ? "count.one" : "count.other", { n: cart.units })}</span> : null}
      </h1>

      <div role="status" className="type-body mt-2 empty:hidden">
        {message}
        {movedToWishlist ? (
          <Link href="/wishlist" className="ml-3 font-semibold text-peacock underline underline-offset-4">
            {t("moved.view")}
          </Link>
        ) : null}
      </div>
      <div role="alert" className="type-body mt-2 font-medium text-error empty:hidden">
        {error}
      </div>

      {cart.lines.length === 0 ? (
        <div className="mt-8 rounded-panel bg-parchment p-8 text-center">
          <h2 className="type-section text-peacock">{t("empty.heading")}</h2>
          <p className="type-body measure mx-auto mt-3">{t("empty.body")}</p>
          <Link href={shopHref} className="type-body mt-6 inline-flex min-h-11 items-center rounded-control border border-peacock bg-peacock px-6 font-semibold text-ivory no-underline hover:bg-tobacco">
            {t("empty.cta")}
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start xl:grid-cols-[1fr_24rem]">
          <ul className="flex flex-col divide-y divide-sage border-y border-sage">
            {cart.lines.map((line) => (
              <Line key={line.id} line={line} t={t} max={max} working={pending && busyId === line.id} onQuantity={setQty} onRemove={remove} onSave={save} />
            ))}
          </ul>

          <aside aria-labelledby="bag-summary" className="rounded-panel bg-parchment p-5 lg:sticky lg:top-24">
            <h2 id="bag-summary" className="type-section text-peacock">
              {t("summary.heading")}
            </h2>
            <dl className="type-body mt-4 flex flex-col gap-2">
              <Row label={t("summary.items", { n: cart.units })} value={formatInr(cart.subtotalPaise)} />
              <Row label={t("summary.delivery")} value={t("summary.free")} />
              <Row label={t("summary.total")} value={formatInr(cart.subtotalPaise)} strong />
            </dl>
            <p className="type-label mt-3 text-muted">{t("summary.tax")}</p>
            {cart.deliveryLabel ? <p className="type-label mt-1 text-muted">{t("summary.date", { date: cart.deliveryLabel })}</p> : null}
            {cart.blocked ? (
              <>
                <Button disabled aria-describedby="bag-checkout-note" className="mt-5 w-full">
                  {t("checkout")}
                </Button>
                <p id="bag-checkout-note" className="type-label mt-2 font-medium text-error">
                  {t("checkout.blocked")}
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
}: {
  line: CartLineView;
  t: ReturnType<typeof makeTranslate>;
  max: number;
  working: boolean;
  onQuantity: (line: CartLineView, quantity: number) => void;
  onRemove: (line: CartLineView) => void;
  onSave: (line: CartLineView) => void;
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
          {line.colour ? <li>{t("line.colour", { value: line.colour })}</li> : null}
          {line.size ? <li>{t("line.size", { value: line.size })}</li> : null}
          {line.stitching ? <li>{t("line.stitching", { details: line.stitching })}</li> : null}
          {line.customColour ? <li>{t("line.custom", { colour: line.customColour })}</li> : null}
          {line.measured ? <li>{t("line.measured")}</li> : null}
          <li>{t("line.unit", { price: formatInr(line.unitPaise) })}</li>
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
          {line.editHref && line.madeToOrder ? (
            <Link href={line.editHref} aria-label={t("line.edit.aria", { name: line.name })} className="type-body inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4">
              {t("line.edit")}
            </Link>
          ) : null}
          <button
            type="button"
            disabled={working}
            aria-label={t("move.aria", { name: line.name })}
            onClick={() => onSave(line)}
            className="type-body min-h-11 font-medium text-peacock underline underline-offset-4 disabled:opacity-60"
          >
            {t("move")}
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

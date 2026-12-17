"use client";

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { useRecent } from "@/components/recent/RecentProvider";
import { HeartButton } from "@/components/wishlist/HeartButton";
import { cn } from "@/lib/cn";
import type { ListingCard } from "@/modules/storefront/listing";

export type QuickViewCopy = {
  open: string;
  /** Contains {name}. */
  label: string;
  close: string;
  sizes: string;
  colour: string;
  /** Contains {name}. */
  maker: string;
  other: string;
  full: string;
  from: string;
};

/**
 * A button over the card's picture that opens the piece in a dialog without
 * leaving the list. Escape or the close button return to the same card, with
 * the filters and scroll untouched. The dialog is built only when opened.
 */
export function QuickView({ card, copy }: { card: ListingCard; copy: QuickViewCopy }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const { record } = useRecent();

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  const picture = card.pictures[view] ?? card.pictures[0];

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => {
          record(card.id);
          setView(0);
          setOpen(true);
        }}
        aria-label={copy.label.replace("{name}", card.name)}
        className={cn(
          "type-label absolute inset-x-3 bottom-3 min-h-11 rounded-control bg-ivory px-3 font-semibold text-peacock transition-opacity",
          "hover:bg-sage focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100",
        )}
      >
        {copy.open}
      </button>
      {open ? (
        <dialog
          ref={dialog}
          aria-labelledby={titleId}
          onClose={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
          className="m-auto max-h-[90dvh] w-[min(52rem,94vw)] overflow-y-auto rounded-panel bg-ivory p-0 text-ink backdrop:bg-peacock/60"
        >
          <div className="relative grid gap-6 p-4 sm:p-6 md:grid-cols-[45%_1fr]">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label={copy.close}
              className="absolute right-2 top-2 z-10 flex size-11 items-center justify-center rounded-full bg-ivory text-2xl text-peacock hover:bg-sage"
            >
              <span aria-hidden="true">×</span>
            </button>
            <div className="flex flex-col gap-3">
              <div className="relative aspect-[4/5] overflow-hidden rounded-panel bg-sage">
                {picture ? <Image src={picture.url} srcSet={picture.srcSet} alt={picture.alt} fill sizes="(min-width: 768px) 24rem, 90vw" className="object-cover" /> : null}
              </div>
              {card.pictures.length > 1 ? (
                <button type="button" onClick={() => setView((v) => (v + 1) % card.pictures.length)} className="type-label self-start font-medium text-peacock underline underline-offset-4">
                  {copy.other}
                </button>
              ) : null}
            </div>
            <div className="flex flex-col gap-3 self-center pr-8">
              <p className="type-label font-semibold uppercase tracking-wider text-madder">{[card.weave, card.state].filter(Boolean).join(" · ")}</p>
              <h2 id={titleId} className="type-section text-peacock">
                {card.name}
              </h2>
              <p className="type-price text-ink">
                {card.priceFrom ? `${copy.from} ` : ""}
                {card.price}
              </p>
              <p className="type-label text-muted">
                {[card.fabric, card.colours.join(", ")].filter(Boolean).join(" · ")}
                {card.maker ? ` · ${copy.maker.replace("{name}", card.maker.name)}` : ""}
              </p>
              {card.description ? <p className="type-body measure">{card.description}</p> : null}
              {card.sizes.length > 0 ? (
                <p className="type-body">
                  <span className="font-semibold">{copy.sizes}</span> {card.sizes.join(", ")}
                </p>
              ) : null}
              <div className="flex items-center gap-3">
                <Link href={card.href} className={buttonClasses("primary", "no-underline")}>
                  {copy.full}
                </Link>
                <HeartButton product={{ id: card.id, name: card.name }} returnTo={card.href} />
              </div>
            </div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}

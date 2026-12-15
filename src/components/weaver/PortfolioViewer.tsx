"use client";

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ViewerSlide = { url: string; alt: string; srcSet?: string; title: string };
export type ViewerCopy = {
  close: string;
  previous: string;
  next: string;
  /** Contains {n} and {total}. */
  counter: string;
};

const Context = createContext<((index: number) => void) | null>(null);

/**
 * Holds the picture viewer for a page. Any ViewerButton inside opens it on its
 * picture. Escape closes it, the arrow keys move between pictures, and focus
 * returns to the button that opened it.
 */
export function PortfolioViewer({ slides, copy, children }: { slides: ViewerSlide[]; copy: ViewerCopy; children: ReactNode }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const total = slides.length;

  const open = useCallback((i: number) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setIndex(i);
    dialog.current?.showModal();
  }, []);
  const move = (step: number) => setIndex((i) => (i + step + total) % total);

  // The dialog stays in the page, closed, so its contents cost nothing until opened.
  useEffect(() => {
    const node = dialog.current;
    const restore = () => opener.current?.focus();
    node?.addEventListener("close", restore);
    return () => node?.removeEventListener("close", restore);
  }, []);

  const slide = slides[index] ?? slides[0];
  return (
    <Context.Provider value={open}>
      {children}
      {slide ? (
        <dialog
          ref={dialog}
          aria-labelledby={titleId}
          onKeyDown={(e) => {
            if (total < 2) return;
            if (e.key === "ArrowLeft") move(-1);
            if (e.key === "ArrowRight") move(1);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
          className="m-auto max-h-[90dvh] w-[min(58rem,94vw)] overflow-y-auto rounded-panel bg-ivory p-4 text-ink backdrop:bg-peacock/60 sm:p-6"
        >
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="type-body min-h-11 rounded-control px-3 font-semibold text-peacock underline underline-offset-4 hover:bg-sage"
            >
              {copy.close}
            </button>
          </div>
          <div className="relative mt-2 aspect-[4/3] max-h-[68dvh] w-full overflow-hidden rounded-panel bg-sage">
            <Image src={slide.url} srcSet={slide.srcSet} alt={slide.alt} fill sizes="(min-width: 960px) 54rem, 90vw" className="object-contain" />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <button type="button" disabled={total < 2} onClick={() => move(-1)} className={navButton}>
              {copy.previous}
            </button>
            <p id={titleId} aria-live="polite" className="type-body text-center">
              <span className="font-semibold">{copy.counter.replace("{n}", String(index + 1)).replace("{total}", String(total))}</span>
              {" · "}
              {slide.title}
            </p>
            <button type="button" disabled={total < 2} onClick={() => move(1)} className={navButton}>
              {copy.next}
            </button>
          </div>
        </dialog>
      ) : null}
    </Context.Provider>
  );
}

const navButton = "type-body min-h-11 rounded-control px-3 font-semibold text-peacock underline underline-offset-4 hover:bg-sage disabled:text-muted disabled:no-underline";

/** A button that opens the viewer on one picture. */
export function ViewerButton({ index, label, className, children }: { index: number; label: string; className?: string; children: ReactNode }) {
  const open = useContext(Context);
  return (
    <button type="button" onClick={() => open?.(index)} aria-haspopup="dialog" aria-label={label} className={cn("text-left", className)}>
      {children}
    </button>
  );
}

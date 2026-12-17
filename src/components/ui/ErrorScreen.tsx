"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { TextileMotif } from "@/components/ui/TextileMotif";

type Props = {
  kicker: string;
  heading: string;
  body: string;
  /** A primary action and a safe alternative. */
  actions: ReactNode;
  /** A short note under the actions, such as a reference number. */
  note?: string;
  /** Announce the screen to assistive technology as it appears (for errors shown in place of a page that was loading). */
  announce?: boolean;
};

/**
 * A full-page error: short recovery words beside the textile motif. Focus moves to the
 * heading when the screen appears, so keyboard and screen-reader users land on it.
 */
export function ErrorScreen({ kicker, heading, body, actions, note, announce }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-[2fr_3fr] lg:px-8 lg:py-20">
      <div className="hidden aspect-[4/5] overflow-hidden rounded-panel md:block">
        <TextileMotif className="size-full" />
      </div>
      <section role={announce ? "alert" : undefined}>
        <p className="type-label font-semibold uppercase tracking-widest text-madder">{kicker}</p>
        <h1 ref={title} tabIndex={-1} className="type-page-title mt-3 text-peacock focus:outline-none">
          {heading}
        </h1>
        <p className="type-body measure mt-3">{body}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div>
        {note ? <p className="type-label mt-6 text-muted">{note}</p> : null}
      </section>
    </div>
  );
}

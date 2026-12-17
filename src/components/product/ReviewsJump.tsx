"use client";

import { useEffect, type ReactNode } from "react";

const TARGET = "pdp-reviews";

/** Opens the Customer reviews section, which starts closed. */
function openReviews(): HTMLDetailsElement | null {
  const section = document.getElementById(TARGET);
  if (!(section instanceof HTMLDetailsElement)) return null;
  section.open = true;
  return section;
}

/**
 * The rating and review count near the title. Following it opens the closed
 * Customer reviews section and scrolls there. Without script it is still a
 * plain link to the section.
 */
export function ReviewsJump({ label, children }: { label: string; children: ReactNode }) {
  // Arriving with the section's address in the link opens it too.
  useEffect(() => {
    if (window.location.hash === `#${TARGET}`) openReviews();
  }, []);

  return (
    <a
      href={`#${TARGET}`}
      aria-label={label}
      onClick={(event) => {
        const section = openReviews();
        if (!section) return;
        event.preventDefault();
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        section.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
        section.querySelector("summary")?.focus({ preventScroll: true });
        history.replaceState(null, "", `#${TARGET}`);
      }}
      className="inline-flex min-h-11 items-center gap-2 text-ink no-underline hover:underline hover:underline-offset-4"
    >
      {children}
    </a>
  );
}

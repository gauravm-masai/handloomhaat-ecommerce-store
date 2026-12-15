"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { rememberListing, recallListing, takeRestore } from "./listingMemory";
import { cn } from "@/lib/cn";

type Listing = {
  /** True while the next set of results is loading. */
  pending: boolean;
  filtersOpen: boolean;
  toggleFilters: () => void;
  /** Change the address's query. Each edit starts from the current address and drops the cursor. */
  update: (edit: (params: URLSearchParams) => void, options?: { replace?: boolean; optimistic?: () => void }) => void;
  params: URLSearchParams;
};

const Context = createContext<Listing | null>(null);

export function useListing(): Listing {
  const value = useContext(Context);
  if (!value) throw new Error("useListing must be used inside ListingShell");
  return value;
}

/**
 * Holds the bits of the listing that several controls share: the address's
 * query, whether results are loading, and whether the filters are open on a
 * small screen. A change moves to the new address without scrolling the page
 * and only the latest request is shown.
 */
export function ListingShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const update = useCallback<Listing["update"]>(
    (edit, options) => {
      const next = new URLSearchParams(search.toString());
      edit(next);
      next.delete("cursor"); // a changed filter starts again from the first page
      const text = next.toString();
      const href = text ? `?${text}` : window.location.pathname;
      start(() => {
        // Shown at once, and dropped when the real results arrive.
        options?.optimistic?.();
        return options?.replace ? router.replace(href, { scroll: false }) : router.push(href, { scroll: false });
      });
    },
    [router, search],
  );

  // Remember where the shopper is, so Back to shop from a product returns here.
  const here = search.toString();
  useEffect(() => {
    const href = here ? `${window.location.pathname}?${here}` : window.location.pathname;
    if (takeRestore()) {
      const memory = recallListing();
      if (memory && memory.href === href) window.scrollTo(0, memory.y);
    }
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => rememberListing({ href, y: window.scrollY }));
    };
    rememberListing({ href, y: window.scrollY });
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      window.removeEventListener("scroll", save);
      cancelAnimationFrame(frame);
    };
  }, [here]);

  const value = useMemo(
    () => ({ pending, filtersOpen, toggleFilters: () => setFiltersOpen((v) => !v), update, params: new URLSearchParams(search.toString()) }),
    [pending, filtersOpen, update, search],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The results area: dimmed and marked busy while new results load. */
export function Results({ children, className }: { children: ReactNode; className?: string }) {
  const { pending } = useListing();
  return (
    <div aria-busy={pending} className={cn("transition-opacity duration-150", pending && "opacity-60", className)}>
      {children}
    </div>
  );
}

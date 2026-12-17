"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// Scroll distance after which the header tightens. Presentation only.
const COMPACT_AFTER_PX = 75;

/** The sticky header bar: 92px tall, 72px once the page is scrolled; every control stays in place. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > COMPACT_AFTER_PX);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header
      data-compact={compact}
      className={cn("group/header print:hidden sticky top-0 z-40 border-b border-tobacco/[.125] bg-ivory transition-[height] duration-[250ms]", compact ? "h-[72px]" : "h-[92px]")}
    >
      {children}
    </header>
  );
}

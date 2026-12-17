"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// Scroll distance after which the header tightens. Presentation only.
const COMPACT_AFTER_PX = 75;

/** The sticky header bar. It tightens its padding once the page is scrolled; every control stays in place. */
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
      className={cn("print:hidden sticky top-0 z-40 border-b border-gold bg-ivory transition-[padding] duration-150", compact ? "py-0" : "py-1")}
    >
      {children}
    </header>
  );
}

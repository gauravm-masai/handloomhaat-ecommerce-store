"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/** The contents rail. The links work without JavaScript; the script only marks where you are. */
export function TermsContents({ label, items }: { label: string; items: { id: string; title: string }[] }) {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const mark = () => {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 3;
      let found = items[0]?.id ?? null;
      for (const { id } of items) if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 160) found = id;
      setCurrent(atEnd ? (items.at(-1)?.id ?? null) : found);
    };
    mark();
    window.addEventListener("scroll", mark, { passive: true });
    return () => window.removeEventListener("scroll", mark);
  }, [items]);

  return (
    <nav aria-label={label} className="lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:overflow-auto print:hidden">
      <p className="type-label mb-2 text-muted">{label}</p>
      <ol>
        {items.map((item, i) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={current === item.id ? "location" : undefined}
              className={cn(
                "type-label flex min-h-11 items-center gap-3 border-l-2 px-3 text-peacock lg:min-h-9",
                current === item.id ? "border-peacock bg-parchment" : "border-transparent",
              )}
            >
              <span className="text-muted">{String(i + 1).padStart(2, "0")}</span>
              {item.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

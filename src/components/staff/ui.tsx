// Small shared pieces of the staff workspace. Colours come from the brand tokens only.
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { initials } from "@/modules/access/policy";

export const control = "type-label min-h-11 rounded-control border border-field-border bg-ivory px-3 text-ink";
export const th = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-peacock";
export const td = "type-label px-4 py-3 align-middle";
export const textButton = "type-label inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4 disabled:opacity-60";

export function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="type-label flex size-10 shrink-0 items-center justify-center rounded-full bg-sage font-semibold text-peacock">
      {initials(name)}
    </span>
  );
}

export function Pill({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "off" }) {
  return (
    <span className={cn("type-label inline-block whitespace-nowrap rounded-full px-3 py-1", tone === "off" ? "border border-madder bg-ivory text-madder" : "bg-sage text-peacock")}>
      {children}
    </span>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="type-label rounded-control bg-sage p-4 text-peacock">{children}</p>;
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="type-label rounded-control border-2 border-error bg-ivory p-3 text-error">
      {children}
    </div>
  );
}

export function Panel({ children }: { children: ReactNode }) {
  return <section className="overflow-hidden rounded-panel border border-parchment bg-ivory">{children}</section>;
}

export function PageHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="type-page-title text-peacock">{title}</h1>
      {action}
    </div>
  );
}

/** The page numbers to show: the first, the last and those around the current page, with null for each gap. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const out: (number | null)[] = [];
  let last = 0;
  for (const n of [...keep].sort((a, b) => a - b)) {
    if (n - last === 2) out.push(last + 1);
    else if (n - last > 2) out.push(null);
    out.push(n);
    last = n;
  }
  return out;
}

/** "Showing 1–6 of 14" with page buttons. */
export function Pager({ page, pages, total, size, onPage }: { page: number; pages: number; total: number; size: number; onPage: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="type-label text-muted">
        Showing {(page - 1) * size + 1}–{Math.min(page * size, total)} of {total}
      </p>
      <div className="flex gap-2">
        {pageWindow(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap-${i}`} aria-hidden="true" className="type-label flex size-11 items-center justify-center text-muted">
              …
            </span>
          ) : (
            <button
              key={n}
              type="button"
              aria-label={`Page ${n}`}
              aria-current={n === page ? "page" : undefined}
              onClick={() => onPage(n)}
              className={cn("type-label size-11 rounded-control border", n === page ? "border-madder bg-madder text-ivory" : "border-field-border text-ink hover:bg-sage")}
            >
              {n}
            </button>
          ),
        )}
      </div>
    </nav>
  );
}

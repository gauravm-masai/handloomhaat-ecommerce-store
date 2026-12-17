"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { NavEntry } from "@/modules/content/nav";

const linkClass = "type-body rounded-control px-2 py-2 font-medium whitespace-nowrap text-peacock no-underline hover:underline";
// The row follows the homepage wireframe: 12px to 16px by window width, 60px tall, a Madder line on hover.
const rowLink = "h-[60px] text-[clamp(0.75rem,1vw,1rem)] font-medium whitespace-nowrap text-peacock no-underline transition-shadow hover:text-madder hover:shadow-[inset_0_-2px_var(--madder)]";

// Not part of the approved menu order, so they sit under "More" instead of crowding the row.
const IN_MORE = ["/membership", "/offers"];

/**
 * Centred navigation with column menus. A menu opens on hover, click, Enter or
 * Space; Escape closes it and returns focus to its button; a click elsewhere
 * closes it too. The same links appear in a simple menu on small screens.
 */
export function MegaNav({
  entries,
  label,
  menuLabel,
  moreLabel,
  browseLabel,
  moreLinks,
  phoneLinks,
}: {
  entries: NavEntry[];
  label: string;
  menuLabel: string;
  moreLabel: string;
  browseLabel: string;
  /** Pages listed under "More" that are not part of the menu held in the database. */
  moreLinks: { label: string; href: string }[];
  /** Header actions that leave the row on a phone and appear in the menu instead. */
  phoneLinks: { label: string; href: string }[];
}) {
  const [open, setOpen] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const menu = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => menu.current?.removeAttribute("open");

  const extra = entries.filter((e) => e.href && IN_MORE.includes(e.href));
  const row: NavEntry[] = entries.filter((e) => !extra.includes(e));
  const links = [...extra.map((e) => ({ label: e.label, href: e.href as string })), ...moreLinks];
  if (links.length > 0) {
    row.push({ label: moreLabel, href: null, columns: [{ heading: moreLabel, links }], picture: null });
  }

  useEffect(() => {
    if (open === null) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      buttons.current[open]?.focus();
      setOpen(null);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <div ref={root} className="hidden xl:block" onMouseLeave={() => setOpen(null)} onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(null);
      }}>
        <nav aria-label={label}>
          <ul className="flex items-center gap-[1.35vw]">
            {row.map((entry, i) => {
              const hasMenu = entry.columns.length > 0;
              return (
                <li key={entry.label} onMouseEnter={() => setOpen(hasMenu ? i : null)}>
                  {hasMenu ? (
                    <button
                      ref={(el) => {
                        buttons.current[i] = el;
                      }}
                      type="button"
                      aria-expanded={open === i}
                      aria-controls={`menu-${i}`}
                      onClick={() => setOpen(open === i ? null : i)}
                      className={cn(rowLink, "inline-flex items-center gap-1")}
                    >
                      {entry.label}
                      <Icon name="chevron" width={16} height={16} className={cn("transition-transform", open === i && "rotate-180")} />
                    </button>
                  ) : entry.href ? (
                    <Link href={entry.href} className={cn(rowLink, "inline-flex items-center")}>
                      {entry.label}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </nav>
        {row.map((entry, i) =>
          entry.columns.length > 0 ? (
            <div
              key={entry.label}
              id={`menu-${i}`}
              hidden={open !== i}
              className="absolute inset-x-0 top-full z-40 border-b border-gold bg-ivory shadow-float"
            >
              <div className="mx-auto grid max-w-page grid-cols-5 gap-8 px-8 py-8">
                {entry.columns.map((column) => (
                  <div key={column.heading} className={column.links.length > 8 ? "col-span-2" : undefined}>
                    <h2 className="type-label mb-3 font-semibold uppercase tracking-widest text-madder">{column.heading}</h2>
                    <ul className={cn("flex flex-col", column.links.length > 8 && "lg:block lg:columns-2 lg:gap-8")}>
                      {column.links.map((l) => (
                        <li key={l.href}>
                          <Link href={l.href} onClick={() => setOpen(null)} className="type-body inline-block py-1 text-peacock no-underline hover:underline">
                            {l.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {entry.href ? (
                  <div className="flex flex-col gap-3">
                    {entry.picture ? (
                      <Link href={entry.href} onClick={() => setOpen(null)} tabIndex={-1} aria-hidden="true" className="relative block aspect-[4/5] w-48 overflow-hidden rounded-panel bg-sage">
                        <Image src={entry.picture.url} alt="" fill sizes="192px" className="object-cover" />
                      </Link>
                    ) : null}
                    <Link href={entry.href} onClick={() => setOpen(null)} className="type-body font-semibold text-peacock underline underline-offset-4">
                      {entry.label} →
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null,
        )}
      </div>

      {/* Below the width the full row needs: the same links in one menu, with each section's links folded under it. */}
      <details ref={menu} className="relative xl:hidden">
        <summary className="type-body flex min-h-11 cursor-pointer items-center rounded-control border border-peacock px-4 font-semibold text-peacock">
          {menuLabel}
        </summary>
        <nav
          aria-label={label}
          className="absolute right-0 z-40 mt-2 flex max-h-[75vh] w-64 flex-col overflow-y-auto rounded-panel border border-field-border bg-ivory p-2 shadow-float"
        >
          {entries.map((entry) => (
            <div key={entry.label}>
              {entry.href ? (
                <Link href={entry.href} onClick={closeMenu} className={cn(linkClass, "flex min-h-11 items-center")}>
                  {entry.label}
                </Link>
              ) : null}
              {entry.columns.length > 0 ? (
                <details className="pl-3">
                  <summary className="type-label flex min-h-11 cursor-pointer items-center px-2 text-taupe">
                    {browseLabel}
                    <span className="sr-only">: {entry.label}</span>
                  </summary>
                  {entry.columns.map((column) => (
                    <div key={column.heading} className="pb-2">
                      <p className="type-label px-2 font-semibold uppercase tracking-widest text-madder">{column.heading}</p>
                      {column.links.map((l) => (
                        <Link key={l.href} href={l.href} onClick={closeMenu} className="type-label flex min-h-11 items-center px-2 text-peacock no-underline hover:underline">
                          {l.label}
                        </Link>
                      ))}
                    </div>
                  ))}
                </details>
              ) : null}
            </div>
          ))}
          {moreLinks.map((l) => (
            <Link key={l.href} href={l.href} onClick={closeMenu} className={cn(linkClass, "flex min-h-11 items-center")}>
              {l.label}
            </Link>
          ))}
          {phoneLinks.map((l) => (
            <Link key={l.href} href={l.href} onClick={closeMenu} className={cn(linkClass, "flex min-h-11 items-center sm:hidden")}>
              {l.label}
            </Link>
          ))}
        </nav>
      </details>
    </>
  );
}

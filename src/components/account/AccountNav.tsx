"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export type AccountNavItem = { href: string; label: string };

/** The My Account side menu. The page you are on is marked for screen readers as well as by colour. */
export function AccountNav({ label, items }: { label: string; items: AccountNavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="border-t border-gold">
      <ul className="flex gap-0 overflow-x-auto lg:block">
        {items.map((item) => {
          // Order pages and their invoices belong to "My orders"; the overview matches only itself.
          const current = path === item.href || (item.href !== "/account" && path.startsWith(`${item.href}/`));
          return (
            <li key={item.href} className="shrink-0 lg:shrink">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "type-body block min-h-11 border-b border-field-border px-4 py-3 no-underline",
                  current ? "bg-peacock text-ivory" : "text-peacock hover:bg-sage",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

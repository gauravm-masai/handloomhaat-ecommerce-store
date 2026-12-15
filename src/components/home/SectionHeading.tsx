import Link from "next/link";
import type { ReactNode } from "react";

/** A section's heading with an optional "view all" link at the right. */
export function SectionHeading({ id, title, link, children }: { id: string; title: string; link?: { label: string; href: string }; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h2 id={id} className="type-section text-peacock">
        {title}
      </h2>
      {children}
      {link ? (
        <Link href={link.href} className="type-body font-semibold text-peacock underline underline-offset-4">
          {link.label}
        </Link>
      ) : null}
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { bar, h2, line } from "./styles";

/** A section's heading with an optional selector in the middle and a "view all" link at the right. */
export function SectionHeading({ id, title, link, children }: { id: string; title: string; link?: { label: string; href: string }; children?: ReactNode }) {
  return (
    <div className={bar}>
      <h2 id={id} className={h2}>
        {title}
      </h2>
      {children}
      {link ? (
        <Link href={link.href} className={line}>
          {link.label}
        </Link>
      ) : null}
    </div>
  );
}

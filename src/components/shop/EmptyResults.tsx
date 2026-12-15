import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

/** No product matches: say so, and offer the way back. Each filter can also be removed from its chip. */
export function EmptyResults({ heading, body, reset }: { heading: string; body: string; reset: { label: string; href: string } }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-panel bg-sage p-6 sm:p-8" role="status">
      <h2 className="type-section text-peacock">{heading}</h2>
      <p className="type-body measure">{body}</p>
      <Link href={reset.href} scroll={false} className={buttonClasses("primary", "no-underline")}>
        {reset.label}
      </Link>
    </div>
  );
}

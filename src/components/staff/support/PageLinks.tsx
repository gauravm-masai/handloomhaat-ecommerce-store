import Link from "next/link";
import { textButton } from "../ui";

type Props = { page: number; pages: number; total: number; noun: string; plural?: string; href: (page: number) => string };

export function PageLinks({ page, pages, total, noun, plural = `${noun}s`, href }: Props) {
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-parchment px-4 py-3">
      <p className="type-label text-muted">
        {total} {total === 1 ? noun : plural} · page {page} of {pages}
      </p>
      <div className="flex gap-4">
        {page > 1 ? (
          <Link href={href(page - 1)} className={textButton}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className={textButton}>
            Next
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

import Link from "next/link";

/** One chip for every applied filter. Following a chip removes just that filter. */
export function ActiveFilters({ label, chips }: { label: string; chips: { id: string; label: string; remove: string; href: string }[] }) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label={label} className="mb-3 flex flex-wrap gap-2">
      {chips.map((chip) => (
        <li key={chip.id}>
          <Link
            href={chip.href}
            scroll={false}
            aria-label={chip.remove}
            className="type-label inline-flex min-h-9 items-center gap-2 rounded-control bg-sage px-3 font-medium text-peacock no-underline hover:bg-parchment"
          >
            {chip.label}
            <span aria-hidden="true">×</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

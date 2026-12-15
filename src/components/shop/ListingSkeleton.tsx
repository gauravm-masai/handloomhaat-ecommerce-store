import { Container } from "@/components/ui/Container";

/** Placeholders with the final aspect ratio, so nothing jumps when the products arrive. */
export function ListingSkeleton({ label }: { label: string }) {
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {label}
      </p>
      <div className="mb-6 h-32 rounded-panel bg-parchment" />
      <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:ml-[14.5rem] lg:grid-cols-3 lg:gap-x-6">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} aria-hidden="true">
            <div className="aspect-[4/5] animate-pulse rounded-panel bg-sage" />
            <div className="mt-3 h-4 w-3/4 animate-pulse rounded-control bg-sage" />
            <div className="mt-2 h-4 w-1/3 animate-pulse rounded-control bg-sage" />
          </li>
        ))}
      </ul>
    </Container>
  );
}

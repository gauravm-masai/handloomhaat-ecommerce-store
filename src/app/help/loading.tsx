import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

/** Placeholders shaped like the support centre, so nothing jumps when it arrives. */
export default async function Loading() {
  const s = await getStrings();
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {s.text("support.loading")}
      </p>
      <div className="h-10 w-64 animate-pulse rounded-control bg-sage" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]" aria-hidden="true">
        <div className="h-96 animate-pulse rounded-panel bg-sage" />
        <div className="h-56 animate-pulse rounded-panel bg-parchment" />
      </div>
    </Container>
  );
}

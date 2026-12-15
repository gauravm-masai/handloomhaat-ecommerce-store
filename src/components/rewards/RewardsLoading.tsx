import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

/** Placeholders shaped like a hero and a row of cards, so nothing jumps when the page arrives. */
export async function RewardsLoading() {
  const s = await getStrings();
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {s.text("rewards.loading")}
      </p>
      <div className="h-10 w-64 animate-pulse rounded-control bg-sage" />
      <div className="mt-8 h-56 animate-pulse rounded-panel bg-sage" aria-hidden="true" />
      <div className="mt-8 grid gap-6 sm:grid-cols-3" aria-hidden="true">
        <div className="h-32 animate-pulse rounded-panel bg-parchment" />
        <div className="h-32 animate-pulse rounded-panel bg-parchment" />
        <div className="h-32 animate-pulse rounded-panel bg-parchment" />
      </div>
    </Container>
  );
}

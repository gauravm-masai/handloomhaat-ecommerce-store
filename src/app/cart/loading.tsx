import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

/** Placeholders shaped like the bag, so nothing jumps when it arrives. */
export default async function Loading() {
  const s = await getStrings();
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {s.text("cart.loading")}
      </p>
      <div className="h-10 w-48 animate-pulse rounded-control bg-sage" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]" aria-hidden="true">
        <div className="flex flex-col gap-6">
          {[0, 1].map((i) => (
            <div key={i} className="grid grid-cols-[6.5rem_1fr] gap-4 sm:grid-cols-[8rem_1fr]">
              <div className="aspect-[4/5] animate-pulse rounded-panel bg-sage" />
              <div className="flex flex-col gap-3">
                <div className="h-5 w-2/3 animate-pulse rounded-control bg-sage" />
                <div className="h-4 w-1/3 animate-pulse rounded-control bg-sage" />
              </div>
            </div>
          ))}
        </div>
        <div className="h-56 animate-pulse rounded-panel bg-parchment" />
      </div>
    </Container>
  );
}

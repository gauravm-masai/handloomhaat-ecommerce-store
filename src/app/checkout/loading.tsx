import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

export default async function Loading() {
  const s = await getStrings();
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {s.text("checkout.loading")}
      </p>
      <div className="h-10 w-48 animate-pulse rounded-control bg-sage" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_24rem]" aria-hidden="true">
        <div className="flex flex-col gap-6">
          <div className="h-80 animate-pulse rounded-panel bg-sage" />
          <div className="h-48 animate-pulse rounded-panel bg-sage" />
        </div>
        <div className="h-72 animate-pulse rounded-panel bg-parchment" />
      </div>
    </Container>
  );
}

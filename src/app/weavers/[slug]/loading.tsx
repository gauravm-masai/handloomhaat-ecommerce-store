import { Container } from "@/components/ui/Container";
import { getStrings } from "@/modules/content/strings";

export default async function Loading() {
  const s = await getStrings();
  return (
    <Container className="py-6" aria-busy="true">
      <p className="sr-only" role="status">
        {s.text("weaver.loading")}
      </p>
      <div className="h-32 animate-pulse rounded-panel bg-parchment" />
      <div className="mt-6 h-40 animate-pulse rounded-panel bg-sage" />
    </Container>
  );
}

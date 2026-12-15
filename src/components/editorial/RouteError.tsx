"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useStrings } from "@/components/ui/StringsContext";

/** A failed read keeps the address; Try again reloads the same page. */
export function RouteError({ prefix, reset }: { prefix: string; reset: () => void }) {
  const t = useStrings();
  return (
    <Container className="py-16" role="alert">
      <h1 className="type-page-title text-peacock">{t(`${prefix}.error.heading`)}</h1>
      <p className="type-body measure mt-3">{t(`${prefix}.error.body`)}</p>
      <Button className="mt-6" onClick={reset}>
        {t(`${prefix}.error.retry`)}
      </Button>
    </Container>
  );
}

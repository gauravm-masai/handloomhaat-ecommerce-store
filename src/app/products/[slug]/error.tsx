"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useStrings } from "@/components/ui/StringsContext";

export default function ProductError({ reset }: { error: Error; reset: () => void }) {
  const t = useStrings();
  return (
    <Container className="py-16" role="alert">
      <h1 className="type-page-title text-peacock">{t("pdp.error.heading")}</h1>
      <p className="type-body measure mt-3">{t("pdp.error.body")}</p>
      <Button className="mt-6" onClick={reset}>
        {t("pdp.error.retry")}
      </Button>
    </Container>
  );
}

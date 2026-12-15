"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useStrings } from "@/components/ui/StringsContext";

/** A failed read changes nothing; Try again reads the page again. */
export default function CheckoutError({ reset }: { error: Error; reset: () => void }) {
  const t = useStrings();
  return (
    <Container className="py-16" role="alert">
      <h1 className="type-page-title text-peacock">{t("checkout.error.heading")}</h1>
      <p className="type-body measure mt-3">{t("checkout.error.body")}</p>
      <Button className="mt-6" onClick={reset}>
        {t("checkout.error.retry")}
      </Button>
    </Container>
  );
}

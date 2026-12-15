"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useStrings } from "@/components/ui/StringsContext";

/** A failed read changes nothing on the server; Try again reads it again. */
export default function OrdersError({ reset }: { error: Error; reset: () => void }) {
  const t = useStrings();
  return (
    <Container className="py-16" role="alert">
      <h1 className="type-page-title text-peacock">{t("after.error.heading")}</h1>
      <p className="type-body measure mt-3">{t("after.error.body")}</p>
      <Button className="mt-6" onClick={reset}>
        {t("after.error.retry")}
      </Button>
    </Container>
  );
}

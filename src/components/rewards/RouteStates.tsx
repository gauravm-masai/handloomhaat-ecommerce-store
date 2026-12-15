"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useStrings } from "@/components/ui/StringsContext";

/** The error screen for membership, offers and reviews. A failed read changes nothing; Try again reads it again. */
export function RewardsError({ reset }: { reset: () => void }) {
  const t = useStrings();
  return (
    <Container className="py-16" role="alert">
      <h1 className="type-page-title text-peacock">{t("rewards.error.heading")}</h1>
      <p className="type-body measure mt-3">{t("rewards.error.body")}</p>
      <Button className="mt-6" onClick={reset}>
        {t("rewards.error.retry")}
      </Button>
    </Container>
  );
}

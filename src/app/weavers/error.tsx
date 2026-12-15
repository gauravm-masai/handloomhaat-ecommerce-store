"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useStrings } from "@/components/ui/StringsContext";

/** A failed read keeps the address, so the filters are kept; Try again reloads the same query. */
export default function DirectoryError({ reset }: { error: Error; reset: () => void }) {
  const t = useStrings();
  return (
    <Container className="py-16" role="alert">
      <h1 className="type-page-title text-peacock">{t("directory.error.heading")}</h1>
      <p className="type-body measure mt-3">{t("directory.error.body")}</p>
      <Button className="mt-6" onClick={reset}>
        {t("directory.error.retry")}
      </Button>
    </Container>
  );
}

"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useStrings } from "@/components/ui/StringsContext";

/** A failed read is not an empty list: the saved pieces are untouched and can be read again. */
export default function WishlistError({ reset }: { error: Error; reset: () => void }) {
  const t = useStrings();
  return (
    <Container className="py-16" role="alert">
      <h1 className="type-page-title text-peacock">{t("wishlist.error.heading")}</h1>
      <p className="type-body measure mt-3">{t("wishlist.error.body")}</p>
      <Button className="mt-6" onClick={reset}>
        {t("wishlist.error.retry")}
      </Button>
    </Container>
  );
}

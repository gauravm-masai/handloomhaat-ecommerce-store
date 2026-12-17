"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { ErrorScreen } from "@/components/ui/ErrorScreen";
import { ERROR_COPY } from "@/lib/error-copy";

/**
 * The shop-wide safety net for a page that failed while reading. Try again only
 * re-reads the page; it never repeats a write. The reference is an opaque id for support,
 * never the error text.
 */
export default function StoreError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const c = ERROR_COPY;
  return (
    <ErrorScreen
      announce
      kicker={c.failure.kicker}
      heading={c.failure.heading}
      body={c.failure.body}
      note={error.digest ? `${c.failure.reference}: ${error.digest}` : undefined}
      actions={
        <>
          <Button onClick={reset}>{c.retry}</Button>
          <ButtonLink href="/help" variant="secondary">
            {c.help}
          </ButtonLink>
        </>
      }
    />
  );
}

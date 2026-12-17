import { ButtonLink } from "@/components/ui/Button";
import { ErrorScreen } from "@/components/ui/ErrorScreen";
import { ERROR_COPY } from "@/lib/error-copy";

/**
 * A product that does not exist, was withdrawn or may not be shown gets one generic page, so
 * it never reveals whether a private or unpublished record exists. It offers the collection
 * and Help instead.
 */
export default function ProductNotFound() {
  const c = ERROR_COPY;
  return (
    <ErrorScreen
      kicker={c.discontinued.kicker}
      heading={c.discontinued.heading}
      body={c.discontinued.body}
      actions={
        <>
          <ButtonLink href="/products">{c.shop}</ButtonLink>
          <ButtonLink href="/help" variant="secondary">
            {c.help}
          </ButtonLink>
        </>
      }
    />
  );
}

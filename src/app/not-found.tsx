import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ButtonLink } from "@/components/ui/Button";
import { ErrorScreen } from "@/components/ui/ErrorScreen";
import { ERROR_COPY } from "@/lib/error-copy";

/**
 * An unknown public address keeps the shop's header and footer. It never repeats the
 * address that was asked for, and says nothing about whether a private record exists.
 */
export default function NotFound() {
  const c = ERROR_COPY;
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <ErrorScreen
          kicker={c.notFound.kicker}
          heading={c.notFound.heading}
          body={c.notFound.body}
          actions={
            <>
              <ButtonLink href="/products">{c.shop}</ButtonLink>
              <ButtonLink href="/help" variant="secondary">
                {c.help}
              </ButtonLink>
            </>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}

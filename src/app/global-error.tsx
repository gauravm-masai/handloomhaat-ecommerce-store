"use client";

import "./globals.css";

/**
 * The last resort, used only when the shop's own layout fails. It stands alone: no database,
 * no menus, no pictures and plain links, so recovery cannot depend on whatever broke.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en-IN">
      <body className="flex min-h-screen items-center justify-center px-4">
        <main id="main" role="alert" className="max-w-xl">
          <p className="type-label font-semibold uppercase tracking-widest text-madder">500 / Server error</p>
          <h1 className="type-page-title mt-3 text-peacock">Something went wrong.</h1>
          <p className="type-body measure mt-3">We couldn’t load HandloomHaat. Please try again in a moment.</p>
          <p className="mt-6 flex flex-wrap gap-6">
            {/* Real navigation: a full reload starts the page afresh. */}
            {/* A plain link on purpose: a full reload re-checks the shop and needs no router. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="type-body font-semibold underline">
              Try again
            </a>
            <a href="/help" className="type-body font-semibold underline">
              Visit Help
            </a>
          </p>
          {error.digest ? <p className="type-label mt-6 text-muted">Reference: {error.digest}</p> : null}
        </main>
      </body>
    </html>
  );
}

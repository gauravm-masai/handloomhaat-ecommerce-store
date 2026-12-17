import type { Metadata } from "next";
import { StaffLogo } from "@/components/ui/Logo";
import { ERROR_COPY } from "@/lib/error-copy";

export const metadata: Metadata = { title: "Back soon", robots: { index: false } };

/**
 * Shown, with a 503 status, for every address while maintenance mode is on (see src/proxy.ts).
 * It reads no database or AI service and shows no menu, so it has no broken links. Check
 * availability is an ordinary link to the home page: if the shop is still closed, the
 * visitor simply lands here again, and no checkout is ever replayed.
 */
export default function Maintenance() {
  const c = ERROR_COPY.maintenance;
  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-4 py-16">
      <StaffLogo className="h-auto w-52" />
      <p className="type-label font-semibold uppercase tracking-widest text-madder">{c.kicker}</p>
      <h1 className="type-page-title text-peacock">{c.heading}</h1>
      <p className="type-body measure">{c.body}</p>
      <p>
        {/* A plain link on purpose: a full reload re-checks the shop and needs no router. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="type-body font-semibold underline">
          {c.check}
        </a>
      </p>
    </main>
  );
}

import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";

/** An unknown address keeps the shop's header and footer. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-24">
        <h1 className="type-section text-peacock">404: This page could not be found.</h1>
      </main>
      <SiteFooter />
    </>
  );
}

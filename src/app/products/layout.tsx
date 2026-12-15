import type { ReactNode } from "react";
import { StringsProvider } from "@/components/ui/StringsContext";
import { getStrings } from "@/modules/content/strings";

// An error screen runs in the browser and cannot read the database, so the
// words it needs are read here and passed down.
const ERROR_KEYS = ["listing.error.heading", "listing.error.body", "listing.error.retry", "pdp.error.heading", "pdp.error.body", "pdp.error.retry"];

export default async function ProductsLayout({ children }: { children: ReactNode }) {
  const s = await getStrings();
  return <StringsProvider strings={Object.fromEntries(ERROR_KEYS.map((k) => [k, s.text(k)]))}>{children}</StringsProvider>;
}

import type { ReactNode } from "react";
import { StringsProvider } from "@/components/ui/StringsContext";
import { getStrings } from "@/modules/content/strings";

// The error screen runs in the browser and cannot read the database, so its words are read here.
const ERROR_KEYS = ["checkout.error.heading", "checkout.error.body", "checkout.error.retry"];

export default async function CheckoutLayout({ children }: { children: ReactNode }) {
  const s = await getStrings();
  return <StringsProvider strings={Object.fromEntries(ERROR_KEYS.map((k) => [k, s.text(k)]))}>{children}</StringsProvider>;
}

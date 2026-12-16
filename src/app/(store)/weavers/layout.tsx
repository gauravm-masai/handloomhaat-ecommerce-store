import type { ReactNode } from "react";
import { StringsProvider } from "@/components/ui/StringsContext";
import { getStrings } from "@/modules/content/strings";

// An error screen runs in the browser and cannot read the database, so the
// words it needs are read here and passed down.
const ERROR_KEYS = ["weaver.error.heading", "weaver.error.body", "weaver.error.retry", "directory.error.heading", "directory.error.body", "directory.error.retry"];

export default async function WeaversLayout({ children }: { children: ReactNode }) {
  const s = await getStrings();
  return <StringsProvider strings={Object.fromEntries(ERROR_KEYS.map((k) => [k, s.text(k)]))}>{children}</StringsProvider>;
}

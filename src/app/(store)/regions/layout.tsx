import type { ReactNode } from "react";
import { ErrorStrings } from "@/components/editorial/States";

export default function Layout({ children }: { children: ReactNode }) {
  return <ErrorStrings keys={["regions.error.heading", "regions.error.body", "regions.error.retry"]}>{children}</ErrorStrings>;
}

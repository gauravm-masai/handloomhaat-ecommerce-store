import type { ReactNode } from "react";
import { ErrorStrings } from "@/components/editorial/States";

export default function Layout({ children }: { children: ReactNode }) {
  return <ErrorStrings keys={["stories.error.heading", "stories.error.body", "stories.error.retry"]}>{children}</ErrorStrings>;
}

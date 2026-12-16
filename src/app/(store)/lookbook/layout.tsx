import type { ReactNode } from "react";
import { ErrorStrings } from "@/components/editorial/States";

export default function Layout({ children }: { children: ReactNode }) {
  return <ErrorStrings keys={["lookbook.error.heading", "lookbook.error.body", "lookbook.error.retry"]}>{children}</ErrorStrings>;
}

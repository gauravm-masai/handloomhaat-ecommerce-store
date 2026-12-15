import type { ReactNode } from "react";
import { ErrorStrings } from "@/components/editorial/States";

export default function Layout({ children }: { children: ReactNode }) {
  return <ErrorStrings keys={["heritage.error.heading", "heritage.error.body", "heritage.error.retry"]}>{children}</ErrorStrings>;
}

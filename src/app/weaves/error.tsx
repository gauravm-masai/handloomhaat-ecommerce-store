"use client";

import { RouteError } from "@/components/editorial/RouteError";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <RouteError prefix="heritage" reset={reset} />;
}

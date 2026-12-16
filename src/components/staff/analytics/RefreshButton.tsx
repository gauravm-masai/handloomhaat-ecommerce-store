"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/Button";

/** Reads the records again for the dates already chosen. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="secondary" pending={pending} pendingLabel="Refreshing…" onClick={() => start(() => router.refresh())}>
      Refresh
    </Button>
  );
}

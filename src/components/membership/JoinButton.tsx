"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { joinNow } from "@/modules/loyalty/actions";

/** Joins at Silver. Pressing it twice, or in two tabs, still gives one membership. Guests are sent to sign in first. */
export function JoinButton({ label, pendingLabel, error, loginHref, variant = "primary", className }: { label: string; pendingLabel: string; error: string; loginHref: string; variant?: "primary" | "secondary"; className?: string }) {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);

  async function join() {
    if (working) return;
    setWorking(true);
    setFailed(false);
    try {
      const result = await joinNow();
      if (!result.ok) router.push(loginHref);
      else router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button onClick={join} pending={working} pendingLabel={pendingLabel} variant={variant} className={className}>
        {label}
      </Button>
      <p role="alert" className="type-label font-medium text-ivory empty:hidden">
        {failed ? error : ""}
      </p>
    </div>
  );
}

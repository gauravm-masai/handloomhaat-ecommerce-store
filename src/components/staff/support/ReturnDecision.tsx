"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { decideReturnAction } from "@/modules/support/staff-actions";
import { Alert, control } from "../ui";

const PROBLEMS: Record<string, string> = {
  decided: "This request has already been decided.",
  reason: "Enter a reason the customer can read.",
  missing: "This request no longer exists.",
  denied: "You no longer have permission to do this. Nothing was changed.",
  server: "Something went wrong and nothing was saved. Try again.",
};

/** Approve a held return, or decline it with a reason. The server decides whether it is still open. */
export function ReturnDecision({ returnId, code }: { returnId: string; code: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  const decide = (input: { approve: boolean; reason?: string }) =>
    startTransition(async () => {
      setProblem("");
      try {
        const result = await decideReturnAction(returnId, input);
        if (!result.ok) setProblem(PROBLEMS[result.problem]);
        router.refresh();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });

  return (
    <div className="mt-3 flex flex-col gap-3">
      {problem ? <Alert>{problem}</Alert> : null}
      <Button className="self-start" pending={pending} onClick={() => decide({ approve: true })}>
        Approve {code} and request pickup
      </Button>
      <label className="type-label flex flex-col gap-2 font-medium">
        Reason for declining (the customer reads this)
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={600} rows={3} className={`${control} py-2`} />
      </label>
      <Button variant="secondary" className="self-start" pending={pending} onClick={() => (reason.trim() ? decide({ approve: false, reason }) : setProblem(PROBLEMS.reason))}>
        Decline {code}
      </Button>
    </div>
  );
}

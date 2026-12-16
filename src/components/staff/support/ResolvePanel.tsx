"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { resolveTicketAction } from "@/modules/support/staff-actions";
import { Alert, control } from "../ui";

const PROBLEMS: Record<string, string> = {
  denied: "You no longer have permission to do this. Nothing was changed.",
  missing: "This ticket can no longer be found.",
  closed: "This ticket is already finished.",
  not_owner: "You do not own this ticket. Nothing was changed.",
  empty: "Write what was done before resolving.",
  blocked: "Something on this ticket is still open.",
  server: "Something went wrong and nothing was saved. Try again.",
};

/** The list of what is still open, or the summary that closes the case. */
export function ResolvePanel({ ticketId, blockers }: { ticketId: string; blockers: string[] }) {
  const router = useRouter();
  const [summary, setSummary] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  if (blockers.length > 0) {
    return (
      <div className="type-label">
        <p className="font-semibold">This ticket cannot be resolved yet:</p>
        <ul className="mt-1 list-disc pl-5">
          {blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </div>
    );
  }
  const resolve = () => {
    if (!summary.trim()) return setProblem(PROBLEMS.empty);
    startTransition(async () => {
      setProblem("");
      try {
        const result = await resolveTicketAction(ticketId, { summary });
        if (!result.ok) setProblem(PROBLEMS[result.problem]);
        router.refresh();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });
  };
  return (
    <div className="flex flex-col gap-3">
      {problem ? <Alert>{problem}</Alert> : null}
      <label className="type-label flex flex-col gap-2 font-medium">
        Resolution summary (the customer reads this)
        <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} maxLength={600} className={`${control} py-2`} />
      </label>
      <Button variant="secondary" className="self-start" pending={pending} onClick={resolve}>
        Resolve ticket
      </Button>
    </div>
  );
}

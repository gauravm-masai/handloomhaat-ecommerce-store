"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { approveRefundAction, askRefundQuestionAction, declineRefundAction, payoutResultAction } from "@/modules/finance/actions";
import { Alert, control, Panel } from "../ui";

const PROBLEMS: Record<string, string> = {
  empty: "Write a note first.",
  stale: "This request changed while you were looking at it. Check it again. Nothing was changed.",
  state: "This request has already moved on. Nothing was changed.",
  waiting: "Customer Support has not answered your question yet.",
  pending: "A question is already waiting for Customer Support.",
  no_payment: "No successful payment is on record, so there is nothing to send money back to.",
  missing: "This request no longer exists.",
  denied: "You no longer have permission to do this. Nothing was changed.",
  server: "Something went wrong and nothing was saved. Try again.",
};

type Props = {
  refundId: string;
  version: number;
  status: string;
  proven: boolean;
  waiting: boolean;
  /** Set while money is on its way. */
  reference: string | null;
  lastFailed: boolean;
  amount: string;
};

type Result = Awaited<ReturnType<typeof approveRefundAction>>;

export function Decision({ refundId, version, status, proven, waiting, reference, lastFailed, amount }: Props) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const open = status === "REQUESTED" || status === "PENDING_REVIEW";
  if (!open && !reference) return null;

  const run = (action: () => Promise<Result>) =>
    startTransition(async () => {
      setProblem("");
      try {
        const result = await action();
        if (!result.ok) setProblem(result.problem === "evidence" ? `${result.reason}. Nothing was changed.` : (PROBLEMS[result.problem] ?? PROBLEMS.server));
        router.refresh();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });

  const decide = (action: typeof approveRefundAction) => (note.trim() ? run(() => action(refundId, { version, note })) : setProblem(PROBLEMS.empty));

  return (
    <Panel>
      <div className="flex flex-col gap-3 p-5 break-words">
        {reference ? (
          <>
            <h2 className="type-section text-peacock">Payment simulator</h2>
            <p className="type-body">
              {amount} is reserved and on its way, operation {reference}. No real money moves. Choose the answer the payment provider gives.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button pending={pending} onClick={() => run(() => payoutResultAction(refundId, { reference, outcome: "SUCCESS" }))}>
                Simulate success
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => run(() => payoutResultAction(refundId, { reference, outcome: "FAILURE" }))}>
                Simulate failure
              </Button>
            </div>
          </>
        ) : (
          <>
            <h2 className="type-section text-peacock">Decision</h2>
            {lastFailed ? <Alert>The last payout failed. No money was sent and the customer was not told it was. You can approve it again.</Alert> : null}
            <label className="type-label flex flex-col gap-1 font-semibold">
              Private note: your reason, or your question for Support
              <textarea className={`${control} min-h-24 py-2 font-normal`} value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} />
            </label>
            <p className="type-label text-muted">The customer never sees this note.</p>
            {waiting ? <p className="type-label text-error">Approval is held until Customer Support answers.</p> : null}
            <div className="flex flex-wrap gap-3">
              <Button pending={pending} disabled={status !== "PENDING_REVIEW" || !proven || waiting} onClick={() => decide(approveRefundAction)}>
                Approve refund
              </Button>
              <Button variant="secondary" disabled={pending || waiting} onClick={() => decide(askRefundQuestionAction)}>
                Ask Support
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => decide(declineRefundAction)}>
                Decline
              </Button>
            </div>
          </>
        )}
        {problem ? <Alert>{problem}</Alert> : null}
      </div>
    </Panel>
  );
}

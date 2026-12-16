"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import type { listPaymentQuestions } from "@/modules/support/finance";
import { answerPaymentQuestionAction } from "@/modules/support/staff-actions";
import { Alert, control, PageHeading, Panel, Pill } from "../ui";
import { words } from "../support/labels";

type Props = Awaited<ReturnType<typeof listPaymentQuestions>>;
type Question = Props["open"][number];

const PROBLEMS: Record<string, string> = {
  empty: "Give the reason for your answer.",
  answered: "This question has already been answered.",
  missing: "This question no longer exists.",
  denied: "You no longer have permission to do this. Nothing was changed.",
  server: "Something went wrong and nothing was saved. Try again.",
};

function QuestionCard({ q }: { q: Question }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  const answer = (confirmed: boolean) => {
    if (!reason.trim()) return setProblem(PROBLEMS.empty);
    startTransition(async () => {
      setProblem("");
      try {
        const result = await answerPaymentQuestionAction(q.id, { confirmed, reason });
        if (!result.ok) setProblem(PROBLEMS[result.problem] ?? PROBLEMS.server);
        router.refresh();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });
  };

  return (
    <Panel>
      <div className="flex flex-col gap-3 p-5 break-words">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="type-section text-peacock">
            {q.order} · {formatInr(q.totalPaise)}
          </h2>
          <Pill tone={q.priority === "HIGH" ? "off" : "plain"}>{words(q.priority)} priority</Pill>
        </div>
        <p className="type-label text-muted">
          {q.ticket} · {words(q.category)} · {q.subject} · asked {q.askedLabel}
        </p>
        <p className="type-body">{q.question}</p>
        <div>
          {q.payments.attempts.length === 0 ? <p className="type-label">No payment is on record.</p> : null}
          {q.payments.attempts.map((p) => (
            <p key={p.id} className="type-label">
              {formatInr(p.amountPaise)} · {p.method} · {words(p.outcome)} · {p.atLabel} · reference {p.reference}
            </p>
          ))}
        </div>
        {q.answer ? (
          <p className="type-body font-semibold">
            Payment {q.answer.confirmed ? "confirmed" : "not confirmed"}: {q.answer.reason}
          </p>
        ) : (
          <>
            {problem ? <Alert>{problem}</Alert> : null}
            <label className="type-label flex flex-col gap-2 font-medium">
              Reason for {q.ticket}
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={600} className={`${control} py-2`} />
            </label>
            <div className="flex flex-wrap gap-3">
              <Button pending={pending} onClick={() => answer(true)}>
                Payment confirmed
              </Button>
              <Button variant="secondary" pending={pending} onClick={() => answer(false)}>
                Not confirmed
              </Button>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

export function PaymentQuestions({ open, answered }: Props) {
  return (
    <>
      <PageHeading title="Payment questions" />
      <div className="flex max-w-3xl flex-col gap-4">
        {open.length === 0 ? <p className="type-body">No question is waiting.</p> : open.map((q) => <QuestionCard key={q.id} q={q} />)}
        {answered.length > 0 ? <h2 className="type-section mt-4 text-peacock">Recently answered</h2> : null}
        {answered.map((q) => (
          <QuestionCard key={q.id} q={q} />
        ))}
      </div>
    </>
  );
}

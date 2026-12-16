"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { answerRefundQuestionAction } from "@/modules/finance/actions";
import type { listRefundQuestions } from "@/modules/finance/decide";
import { Alert, Panel } from "../ui";

type Question = Awaited<ReturnType<typeof listRefundQuestions>>[number];

const PROBLEMS: Record<string, string> = {
  empty: "Write an answer first.",
  answered: "This question has already been answered.",
  missing: "This question no longer exists.",
  denied: "You no longer have permission to do this. Nothing was changed.",
  server: "Something went wrong and nothing was saved. Try again.",
};

function Card({ q }: { q: Question }) {
  const router = useRouter();
  const [answer, setAnswer] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  const send = () => {
    if (!answer.trim()) return setProblem(PROBLEMS.empty);
    startTransition(async () => {
      setProblem("");
      try {
        const result = await answerRefundQuestionAction(q.id, { answer });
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
        <Link href={`/internal/support/orders/${q.orderId}`} className="type-body font-semibold text-action underline underline-offset-4">
          {q.code} · {q.order}
        </Link>
        {q.ticket ? <p className="type-label text-muted">Ticket {q.ticket}</p> : null}
        <p className="type-body">{q.question}</p>
        <Field label={`Answer for ${q.code}`} value={answer} maxLength={600} onChange={(e) => setAnswer(e.target.value)} />
        <Button className="self-start" pending={pending} onClick={send}>
          Send answer
        </Button>
        {problem ? <Alert>{problem}</Alert> : null}
      </div>
    </Panel>
  );
}

export function RefundQuestions({ questions }: { questions: Question[] }) {
  if (questions.length === 0) return null;
  return (
    <section className="mt-6 flex max-w-5xl flex-col gap-4">
      <h2 className="type-section text-peacock">Finance is asking</h2>
      {questions.map((q) => (
        <Card key={q.id} q={q} />
      ))}
    </section>
  );
}

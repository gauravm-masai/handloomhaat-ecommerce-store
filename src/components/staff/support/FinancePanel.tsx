"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import type { TicketFinance } from "@/modules/support/finance";
import { askFinanceAction, requestRefundAction } from "@/modules/support/staff-actions";
import { Alert, control, Note } from "../ui";
import { words } from "./labels";

const PROBLEMS: Record<string, string> = {
  denied: "You no longer have permission to do this. Nothing was changed.",
  missing: "That order line can no longer be found.",
  closed: "This ticket is finished. Nothing was changed.",
  not_owner: "You do not own this ticket. Nothing was changed.",
  empty: "Fill in the box before sending.",
  pending: "Finance has not answered the last question yet.",
  not_eligible: "Nothing on this line can be refunded: it is neither cancelled nor an accepted return.",
  server: "Something went wrong and nothing was saved. Try again.",
};
type Props = { ticketId: string; finance: TicketFinance; canAct: boolean; canRequestRefund: boolean };

/** Payment facts from Finance, and refund requests to it. Support can decide neither. */
export function FinancePanel({ ticketId, finance, canAct, canRequestRefund }: Props) {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const waiting = finance.questions.some((q) => !q.answer);
  // Only items with money to refund or a refund request on record; the rest are not what this ticket is about.
  const relevant = finance.lines.filter((l) => l.remainingPaise > 0 || l.existingStatus);
  const hidden = finance.lines.length - relevant.length;

  const run = (work: () => ReturnType<typeof askFinanceAction>, done: string, after: () => void) =>
    startTransition(async () => {
      setProblem("");
      setNotice("");
      try {
        const result = await work();
        if (result.ok) {
          setNotice(done);
          after();
        } else setProblem(result.problem === "exists" ? `A refund request already covers this line (${words(result.status)}).` : PROBLEMS[result.problem]);
        router.refresh();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });
  const area = (label: string, value: string, set: (v: string) => void) => (
    <label className="type-label flex flex-col gap-2 font-medium">
      {label}
      <textarea value={value} onChange={(e) => set(e.target.value)} rows={2} maxLength={400} className={`${control} py-2`} />
    </label>
  );

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className={notice ? "type-label rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      {problem ? <Alert>{problem}</Alert> : null}

      <div>
        <h3 className="type-body font-semibold">Payment of {finance.payments.orderNumber}</h3>
        {finance.payments.attempts.length === 0 ? <p className="type-label text-muted">No payment is on record.</p> : null}
        {finance.payments.attempts.map((p) => (
          <p key={p.id} className="type-label break-words">
            {formatInr(p.amountPaise)} · {p.method} · {words(p.outcome)} · {p.reference}
          </p>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="type-body font-semibold">Questions to Finance</h3>
        {finance.questions.map((q) => (
          <p key={q.id} className="type-label rounded-control border border-field-border p-3 break-words">
            {q.question}
            <span className="block text-muted">{q.answer ?? `Waiting for Finance since ${q.askedLabel}`}</span>
          </p>
        ))}
        {canAct && !waiting ? (
          <>
            {area("Question for Finance", question, setQuestion)}
            <Button variant="secondary" className="self-start" pending={pending} onClick={() => (question.trim() ? run(() => askFinanceAction(ticketId, { question }), "Sent to Finance. The ticket stays with you.", () => setQuestion("")) : setProblem(PROBLEMS.empty))}>
              Ask Finance
            </Button>
          </>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="type-body font-semibold">Refunds</h3>
        {finance.lines.length > 0 && relevant.length === 0 ? <p className="type-label text-muted">Nothing in this order can be refunded: no item is cancelled or has an accepted return.</p> : null}
        {relevant.map((l) => (
          <div key={l.itemId} className="rounded-control border border-field-border p-3">
            <p className="type-label font-semibold">{l.name}</p>
            <p className="type-label text-muted">
              {l.remainingPaise > 0
                ? `${l.reason} · ${formatInr(l.remainingPaise)} can be requested`
                : l.existingStatus
                  ? `Refund request on record: ${words(l.existingStatus)}`
                  : ""}
            </p>
            {canAct && canRequestRefund && l.remainingPaise > 0 ? (
              <div className="mt-2 flex flex-col gap-2">
                {area(`Reason for refunding ${l.name}`, reasons[l.itemId] ?? "", (v) => setReasons({ ...reasons, [l.itemId]: v }))}
                <Button
                  className="self-start"
                  pending={pending}
                  onClick={() =>
                    reasons[l.itemId]?.trim()
                      ? run(() => requestRefundAction(ticketId, { itemId: l.itemId, reason: reasons[l.itemId] }), "Sent to Finance.", () => setReasons({}))
                      : setProblem(PROBLEMS.empty)
                  }
                >
                  Request {formatInr(l.remainingPaise)}
                </Button>
              </div>
            ) : null}
          </div>
        ))}
        {hidden > 0 && relevant.length > 0 ? <p className="type-label text-muted">{hidden === 1 ? "1 other item has" : `${hidden} other items have`} nothing to refund.</p> : null}
      </div>
      <Note>Only the Human Finance Manager can approve and process a refund.</Note>
    </div>
  );
}

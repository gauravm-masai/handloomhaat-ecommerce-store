"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { formatInr } from "@/lib/money";
import type { listPaymentEnquiries } from "@/modules/finance/enquiries";
import { answerPaymentQuestionAction } from "@/modules/support/staff-actions";
import { Select } from "../marketing/shared";
import { METHOD, words } from "../support/labels";
import { PageLinks } from "../support/PageLinks";
import { Alert, control, PageHeading, Panel, Pill, textButton } from "../ui";

type Props = Awaited<ReturnType<typeof listPaymentEnquiries>> & { canViewInvoice: boolean };
type Question = Props["rows"][number];

const PROBLEMS: Record<string, string> = {
  empty: "Give the reason for your answer.",
  answered: "This question has already been answered.",
  missing: "This question no longer exists.",
  denied: "You no longer have permission to do this. Nothing was changed.",
  server: "Something went wrong and nothing was saved. Try again.",
};

function QuestionCard({ q, canViewInvoice }: { q: Question; canViewInvoice: boolean }) {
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
          <Pill>{q.answer ? "Answered" : "Needs review"}</Pill>
        </div>
        <p className="type-label text-muted">
          {q.ticket} · {words(q.category)} · {q.subject} · {q.customer} · asked by {q.askedBy}, {q.askedLabel}
        </p>
        <p className="type-body">{q.question}</p>
        <div className="flex flex-col gap-2">
          <p className="type-label font-semibold">
            Paid {formatInr(q.paidPaise)} in {q.successes} successful {q.successes === 1 ? "payment" : "payments"}
            {q.paidFor !== q.order ? `, taken on order ${q.paidFor}` : ""}
          </p>
          {q.attempts.length === 0 ? <p className="type-label">No payment is on record.</p> : null}
          {q.attempts.map((p) => (
            <div key={p.id} className="type-label">
              <p>
                {formatInr(p.amountPaise)} · {METHOD[p.method]} · {words(p.outcome)} · {p.atLabel} · reference {p.reference}
              </p>
              <p className={p.state === "MISMATCH" ? "text-error" : "text-muted"}>
                {words(p.state)}: {p.reason}
              </p>
              {p.flag ? <p className="text-error">Flagged: {p.flag}</p> : null}
            </div>
          ))}
          {q.invoiceNumber && canViewInvoice ? (
            <Link href={`/internal/finance/invoices/${q.orderId}`} className={textButton}>
              Invoice {q.invoiceNumber}
            </Link>
          ) : null}
        </div>
        {q.answer ? (
          <>
            <p className="type-body font-semibold">
              Payment {q.answer.confirmed ? "confirmed" : "not confirmed"}: {q.answer.reason}
            </p>
            <p className="type-label text-muted">
              {q.answer.by}, {q.answer.atLabel}
            </p>
          </>
        ) : (
          <>
            <p className="type-label text-muted">
              Your finding goes privately to Support, who reply to the customer. It does not approve a refund, and these records cannot show what happened at the customer’s bank.
            </p>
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

export function PaymentQuestions({ filter, rows, total, pages, counts, canViewInvoice }: Props) {
  const href = (page: number) => `?${new URLSearchParams({ q: filter.search, state: filter.state, page: String(page) })}`;

  return (
    <>
      <PageHeading title="Payment enquiries" />
      <div className="flex max-w-3xl flex-col gap-4">
        <form method="get" key={href(1)} className="flex flex-wrap items-end gap-3">
          <Field label="Search ticket, order, payment or customer" name="q" type="search" defaultValue={filter.search} />
          <Select
            label="Status"
            name="state"
            defaultValue={filter.state}
            options={[
              { value: "", label: "All" },
              { value: "OPEN", label: `Needs review (${counts.open})` },
              { value: "ANSWERED", label: `Answered (${counts.answered})` },
            ]}
          />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {rows.length === 0 ? <p className="type-body">No payment enquiries match.</p> : rows.map((q) => <QuestionCard key={q.id} q={q} canViewInvoice={canViewInvoice} />)}
        <PageLinks page={filter.page} pages={pages} total={total} noun="enquiry" plural="enquiries" href={href} />
      </div>
    </>
  );
}

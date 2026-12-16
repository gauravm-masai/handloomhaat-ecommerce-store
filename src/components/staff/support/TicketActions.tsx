"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { claimTicketAction, writeOnTicketAction } from "@/modules/support/staff-actions";
import type { WriteMode } from "@/modules/support/staff";
import { Select } from "../marketing/shared";
import { Alert, control, Note } from "../ui";

const MODES: Record<WriteMode, { label: string; send: string; hint: string; done: string }> = {
  reply: { label: "Reply", send: "Send reply", hint: "Visible to the customer.", done: "Reply sent." },
  request: { label: "Request information", send: "Ask the customer", hint: "Visible to the customer. The ticket waits for them and they get one message.", done: "Request sent." },
  note: { label: "Private note", send: "Save note", hint: "Private. Only the support team sees it.", done: "Private note saved." },
};
const PROBLEMS: Record<string, string> = {
  denied: "You no longer have permission to do this. Nothing was changed.",
  missing: "This ticket no longer exists.",
  closed: "This ticket is finished. Nothing was changed.",
  not_owner: "You do not own this ticket. Nothing was changed.",
  empty: "Enter a message of up to 1,000 characters.",
  server: "Something went wrong and nothing was saved. Your words are kept. Try again.",
};

type Props = { ticketId: string; open: boolean; owner: { name: string; mine: boolean } | null };

/** Take the ticket, then write on it. What is allowed is checked again on the server. */
export function TicketActions({ ticketId, open, owner }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<WriteMode>("reply");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();

  const run = (work: () => ReturnType<typeof claimTicketAction>, done: string, after?: () => void) =>
    startTransition(async () => {
      setProblem("");
      setNotice("");
      try {
        const result = await work();
        if (result.ok) {
          setNotice(done);
          after?.();
        } else setProblem(result.problem === "taken" ? `${result.owner} already owns this ticket.` : PROBLEMS[result.problem]);
        router.refresh();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });

  return (
    <div className="mt-4 flex flex-col gap-3">
      <p role="status" className={notice ? "type-label rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      {problem ? <Alert>{problem}</Alert> : null}
      {!open ? null : !owner ? (
        <Button className="self-start" pending={pending} onClick={() => run(() => claimTicketAction(ticketId), "The ticket is yours.")}>
          Take this ticket
        </Button>
      ) : !owner.mine ? (
        <Note>{owner.name} owns this ticket. You can read it but not write on it.</Note>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return setProblem(PROBLEMS.empty);
            run(() => writeOnTicketAction(ticketId, { mode, text }), MODES[mode].done, () => setText(""));
          }}
        >
          <Select label="Type" value={mode} onChange={(e) => setMode(e.target.value as WriteMode)} options={Object.entries(MODES).map(([value, m]) => ({ value, label: m.label }))} />
          <label className="type-label flex flex-col gap-2 font-medium">
            Message
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={4} className={`${control} py-2`} />
          </label>
          <p className="type-label text-muted">{MODES[mode].hint}</p>
          <Button type="submit" className="self-start" pending={pending}>
            {MODES[mode].send}
          </Button>
        </form>
      )}
    </div>
  );
}

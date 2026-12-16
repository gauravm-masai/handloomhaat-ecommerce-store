"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { rateAction, reopenAction } from "@/modules/support/actions";
import type { TicketView } from "@/modules/support/tickets";

type Copy = Record<string, string>;
const MAX_BYTES = 3 * 1024 * 1024;
const control = "type-body mt-1 min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/** One ticket: its public conversation, its status and next step, and what the shopper may do now. Internal notes never reach this. */
export function TicketDetail({ ticket, copy, onClose }: { ticket: TicketView; copy: Copy; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reply, setReply] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [score, setScore] = useState(5);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function run(fn: () => Promise<{ kind: string }>, after?: () => void) {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      const result = await fn();
      if (result.kind === "ok") {
        after?.();
        router.refresh();
      } else if (result.kind === "signin") router.push("/login?next=/help");
      else setError(copy["detail.error"]);
    } catch {
      setError(copy["detail.error"]);
    } finally {
      setWorking(false);
    }
  }

  /** A refused or failed send keeps the words and the chosen file. */
  async function sendReply() {
    if (working) return;
    if (!reply.trim()) return setError(copy["detail.replyEmpty"]);
    if (file && file.size > MAX_BYTES) return setError(copy["err.size"]);
    setWorking(true);
    setError("");
    try {
      const body = new FormData();
      body.set("text", reply);
      if (file) body.set("attachment", file);
      const response = await fetch(`/api/support/tickets/${ticket.id}/replies`, { method: "POST", body });
      const result = (await response.json()) as { kind: string; errors?: { attachment?: string } };
      if (result.kind === "ok") {
        setReply("");
        setFile(null);
        if (picker.current) picker.current.value = "";
        router.refresh();
      } else if (result.kind === "signin") router.push("/login?next=/help");
      else if (result.errors?.attachment) setError(copy[`err.${result.errors.attachment}`]);
      else setError(copy[result.kind === "upload_failed" ? "err.upload" : result.kind === "full" ? "err.files" : "detail.error"]);
    } catch {
      setError(copy["detail.error"]);
    } finally {
      setWorking(false);
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby={`t-${ticket.id}`} className="m-auto max-h-[90vh] w-[min(36rem,94vw)] overflow-auto rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60">
      <div className="flex items-start justify-between gap-4">
        <h2 id={`t-${ticket.id}`} className="type-section text-peacock">{ticket.code}</h2>
        <button type="button" onClick={() => dialog.current?.close()} className="type-body min-h-11 text-peacock underline underline-offset-4">{copy["detail.close"]}</button>
      </div>
      <p className="type-label font-semibold uppercase tracking-wider text-madder">{copy[`status.${ticket.status}`]}</p>
      <p className="type-body mt-1">{copy[`next.${ticket.status}`]}</p>
      <p className="type-label mt-1 text-muted">
        {[ticket.context, copy["tickets.priority"].replace("{priority}", copy[`priority.${ticket.priority}`]), ticket.createdLabel].filter(Boolean).join(" · ")}
      </p>
      {ticket.attachments.map((a) => (
        <p key={a} className="type-label text-muted">{copy["detail.attachment"].replace("{name}", a)}</p>
      ))}
      <ul className="mt-3 flex flex-col gap-2">
        {ticket.messages.map((m) => (
          <li key={m.id} className={`type-body whitespace-pre-wrap break-words rounded-control border border-field-border p-3 ${m.from === "CUSTOMER" ? "bg-parchment" : ""}`}>
            <span className="type-label block text-muted">{copy[`detail.from.${m.from}`]} · {m.atLabel}</span>
            {m.body}
          </li>
        ))}
      </ul>

      {ticket.closed ? (
        <div className="mt-4">
          {ticket.rating ? (
            <p className="type-body">{copy["detail.rated"].replace("{score}", String(ticket.rating))}</p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <label className="type-body">
                {copy["detail.rate"]}
                <select value={score} onChange={(e) => setScore(Number(e.target.value))} className={control}>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <Button variant="secondary" pending={working} onClick={() => run(() => rateAction(ticket.id, score))}>{copy["detail.rateSend"]}</Button>
            </div>
          )}
          <button type="button" disabled={working} onClick={() => run(() => reopenAction(ticket.id))} className="type-body mt-3 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
            {copy["detail.reopen"]}
          </button>
        </div>
      ) : (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void sendReply();
          }}
        >
          <label className="type-body block">
            {copy["detail.reply"]}
            <textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={600} className={`${control} min-h-20`} />
          </label>
          <label className="type-body mt-3 block">
            {copy["detail.file"]}
            <input ref={picker} type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={control} />
          </label>
          <Button type="submit" className="mt-3" pending={working}>{copy["detail.send"]}</Button>
        </form>
      )}
      <p role="alert" className="type-body mt-3 text-error">{error}</p>
    </dialog>
  );
}

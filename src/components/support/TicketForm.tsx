"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { ChatProof } from "@/modules/support/transcript";

type Copy = Record<string, string>;
export type FormContext = { orderId?: string; lineId?: string; chat?: ChatProof; related: string };

const TOPICS = ["DELIVERY", "PRODUCT", "RETURN", "PAYMENT", "SAFETY", "LEGAL", "GENERAL"] as const;
const MAX_BYTES = 3 * 1024 * 1024;
const control = "type-body mt-1 min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/**
 * The ticket dialog. Everything typed stays here, so a refused file or a lost
 * connection never empties it. The ticket's key is made once when the dialog
 * opens, so sending the same form twice, or again after a failure, gives one ticket.
 */
export function TicketForm({
  copy, human, initialText, context, onClose, onDone,
}: {
  copy: Copy; human: boolean; initialText: string; context: FormContext;
  onClose: () => void; onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [requestKey] = useState(() => crypto.randomUUID());
  const [related, setRelated] = useState(context.related ? "order" : "general");
  const [topic, setTopic] = useState<string>(/charged twice|payment/i.test(initialText) ? "PAYMENT" : "DELIVERY");
  const [text, setText] = useState(initialText);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (working) return;
    if (!text.trim()) return setError(copy["err.text"]);
    if (file && file.size > MAX_BYTES) return setError(copy["err.size"]);
    setWorking(true);
    setError("");
    try {
      const form = new FormData();
      form.set("requestKey", requestKey);
      form.set("topic", topic);
      form.set("text", text);
      form.set("human", human ? "1" : "0");
      if (related === "order") {
        if (context.orderId) form.set("orderId", context.orderId);
        if (context.lineId) form.set("lineId", context.lineId);
      }
      if (context.chat) form.set("chat", JSON.stringify(context.chat));
      if (file) form.set("attachment", file);
      const response = await fetch("/api/support/tickets", { method: "POST", body: form });
      const result = (await response.json()) as { kind: string; code?: string; errors?: { text?: string; attachment?: string } };
      if (result.kind === "created" || result.kind === "existing") {
        const template = copy[result.kind === "created" ? "ticket.created" : "ticket.existing"];
        dialog.current?.close();
        onDone(template.replace("{code}", result.code ?? ""));
      } else if (result.kind === "upload_failed") {
        setError(copy["err.upload"]);
      } else if (result.kind === "invalid") {
        const a = result.errors?.attachment;
        setError(a ? copy[`err.${a}`] : copy["err.text"]);
      } else {
        setError(copy["err.general"]);
      }
    } catch {
      setError(copy["err.general"]);
    } finally {
      setWorking(false);
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="ticket-form-title" className="m-auto max-h-[90vh] w-[min(36rem,94vw)] overflow-auto rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60">
      <form onSubmit={submit} noValidate>
        <div className="flex items-start justify-between gap-4">
          <h2 id="ticket-form-title" className="type-section text-peacock">{human ? copy["form.titleHuman"] : copy["form.title"]}</h2>
          <button type="button" onClick={() => dialog.current?.close()} className="type-body min-h-11 text-peacock underline underline-offset-4">{copy["form.close"]}</button>
        </div>
        <label className="type-body mt-3 block">
          {copy["form.related"]}
          <select value={related} onChange={(e) => setRelated(e.target.value)} className={control}>
            {context.related ? <option value="order">{context.related}</option> : null}
            <option value="general">{copy["form.general"]}</option>
          </select>
        </label>
        <label className="type-body mt-3 block">
          {copy["form.topic"]}
          <select value={topic} onChange={(e) => setTopic(e.target.value)} className={control}>
            {TOPICS.map((t) => (
              <option key={t} value={t}>{copy[`topic.${t}`]}</option>
            ))}
          </select>
        </label>
        <label className="type-body mt-3 block">
          {copy["form.issue"]}
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} className={`${control} min-h-28`} aria-invalid={error === copy["err.text"] || undefined} />
        </label>
        <label className="type-body mt-3 block">
          {copy["form.attachment"]}
          <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-describedby="ticket-file-help" className={control} />
        </label>
        <p id="ticket-file-help" className="type-label mt-1 text-muted">{copy["form.attachmentHelp"]}</p>
        {context.chat ? <p className="type-label mt-2 text-muted">{copy["form.chatKept"]}</p> : null}
        <p role="alert" className="type-body mt-3 text-error">{error}</p>
        <Button type="submit" className="mt-4" pending={working} pendingLabel={copy["form.sending"]}>{copy["form.submit"]}</Button>
      </form>
    </dialog>
  );
}

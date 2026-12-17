"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { setAiConsent } from "@/modules/ai/actions";
import { OrderPicker } from "./OrderPicker";
import { TicketDetail } from "./TicketDetail";
import { TicketForm, type FormContext } from "./TicketForm";
import type { SupportOrder } from "@/modules/support/options";
import type { ChatProof } from "@/modules/support/transcript";
import type { TicketView } from "@/modules/support/tickets";

type Copy = Record<string, string>;
type Message = { role: "you" | "assistant"; text: string };
type ChatReply = { kind: string; chat?: ChatProof; text?: string; handoff?: boolean; left?: number; limit?: number };

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (w, k: string) => String(v[k] ?? w));
const select = "type-body min-h-11 max-w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/**
 * The signed-in support centre: the chat, the ticket buttons and the shopper's
 * tickets. The chat sends text only; which order it is about is checked on the
 * server on every message. Changing the order or item starts a fresh chat. A
 * message that fails keeps its text and its key, so sending it again never
 * takes two messages from the daily allowance.
 */
export function SupportCentre({
  orders, initialOrder, initialLine, left: leftStart, limit, aiConsent, tickets, stageLabels, copy,
}: {
  orders: SupportOrder[]; initialOrder: string; initialLine: string; left: number; limit: number; aiConsent: boolean;
  tickets: TicketView[]; stageLabels: Record<string, string>; copy: Copy;
}) {
  const router = useRouter();
  const [orderId, setOrderId] = useState(initialOrder);
  const [lineId, setLineId] = useState(initialLine);
  const [messages, setMessages] = useState<Message[]>([]);
  // The temporary chat as the server signed it. It lives only on this page.
  const [chat, setChat] = useState<ChatProof | undefined>();
  const [left, setLeft] = useState(leftStart);
  const [aiAllowed, setAiAllowed] = useState(aiConsent);
  const [text, setText] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<{ human: boolean; text: string; open: number } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const opens = useRef(0);

  const order = orders.find((o) => o.id === orderId);
  const line = order?.lines.find((l) => l.id === lineId);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, pending]);

  const reset = (o: string, l: string) => {
    setOrderId(o);
    setLineId(l);
    setMessages([]);
    setChat(undefined);
    setError("");
  };

  async function send(question: string) {
    const q = question.trim();
    if (!q || pending) return;
    if (!navigator.onLine) return setError(copy["chat.offline"]);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat, orderId: orderId || undefined, lineId: lineId || undefined, text: q, requestKey: key }),
      });
      const result = (await response.json()) as ChatReply;
      if (result.kind === "answer") {
        setMessages((m) => [...m, { role: "you", text: q }, { role: "assistant", text: result.text ?? "" }]);
        setChat(result.chat);
        setLeft(result.left ?? 0);
        setText("");
        setKey(crypto.randomUUID());
        if (result.handoff) setForm({ human: true, text: q, open: ++opens.current });
      } else if (result.kind === "expired") {
        setMessages([]);
        setChat(undefined);
        setError(copy["chat.expired"]);
      } else if (result.kind === "limit") {
        setLeft(0);
        setError(copy["chat.limit"]);
      } else if (result.kind === "aiConsent") {
        setAiAllowed(false);
        setError(copy["chat.aiConsentNeeded"]);
      } else if (result.kind === "unavailable") {
        setError(copy["chat.unavailable"]);
      } else if (result.kind === "signin") {
        router.push("/login?next=/help");
      } else {
        setError(copy["chat.error"]);
      }
    } catch {
      setError(copy["chat.error"]);
    } finally {
      setPending(false);
    }
  }

  async function allowAi(on: boolean) {
    setError("");
    setAiAllowed(on);
    const saved = await setAiConsent(on).catch(() => false);
    if (!saved) {
      setAiAllowed(!on);
      setError(copy["chat.aiConsentSave"]);
    }
  }

  const context: FormContext = { orderId: orderId || undefined, lineId: lineId || undefined, chat, related: order ? `${order.number}${line ? ` · ${line.name}` : ""}` : "" };
  const greeting = line ? fill(copy["chat.greeting"], { item: line.name }) : order ? fill(copy["chat.greeting"], { item: order.number }) : copy["chat.greetingGeneral"];
  const viewed = tickets.find((t) => t.id === viewing);

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(18rem,1fr)] lg:items-start">
      <section aria-labelledby="chat-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="chat-title" className="type-section text-peacock">{copy["chat.title"]}</h2>
          <p className="type-label text-muted">{fill(copy["chat.left"], { left, limit })}</p>
        </div>
        {notice ? <p role="status" className="type-body mt-3 rounded-control border border-peacock bg-sage p-3 text-peacock">{notice}</p> : null}
        <div className="mt-3 flex flex-wrap gap-3">
          <OrderPicker orders={orders} value={orderId} stageLabels={stageLabels} copy={copy} onChange={(id) => reset(id, "")} />
          {order ? (
            <select aria-label={copy["chat.item"]} value={lineId} onChange={(e) => reset(orderId, e.target.value)} className={select}>
              <option value="">{copy["chat.allItems"]}</option>
              {order.lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          ) : null}
          {order ? (
            <Link href={`/account/orders/${order.id}`} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
              {copy["chat.orderLink"]}
            </Link>
          ) : null}
        </div>
        <label className="type-label mt-3 flex items-start gap-2 text-ink">
          <input type="checkbox" checked={aiAllowed} onChange={(e) => void allowAi(e.target.checked)} className="mt-1 size-5 shrink-0 accent-peacock" />
          <span>{copy["chat.aiConsent"]}</span>
        </label>
        <div ref={log} role="log" aria-label={copy["chat.log"]} aria-live="polite" tabIndex={0} className="mt-3 h-80 overflow-auto rounded-panel border border-field-border p-3">
          <p className="type-body mb-2 max-w-[87%] whitespace-pre-wrap break-words rounded-control bg-sage p-3">{greeting}</p>
          {messages.map((m, i) => (
            <p key={i} className={`type-body mb-2 max-w-[87%] whitespace-pre-wrap break-words rounded-control p-3 ${m.role === "you" ? "ml-auto bg-parchment" : "bg-sage"}`}>
              <span className="sr-only">{m.role === "you" ? copy["chat.you"] : copy["chat.assistant"]}: </span>
              {m.text}
            </p>
          ))}
          {pending ? <p className="type-label text-muted">{copy["chat.sending"]}</p> : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["where", "refund", "care"] as const).map((k) => (
            <button key={k} type="button" disabled={pending || left === 0} onClick={() => send(copy[`chat.chip.${k}`])} className="type-label min-h-11 rounded-full border border-peacock px-4 text-peacock hover:bg-sage disabled:opacity-60">
              {copy[`chat.chip.${k}`]}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="mt-3 flex gap-3">
          <input aria-label={copy["chat.input"]} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder={copy["chat.placeholder"]} required className={`${select} min-w-0 flex-1`} />
          <Button type="submit" pending={pending} pendingLabel={copy["chat.sending"]} disabled={left === 0}>{copy["chat.send"]}</Button>
        </form>
        <p role="alert" className="type-body mt-2 text-error">{error}</p>
        <p className="type-label text-muted">{copy["chat.note"]} {copy["chat.reset"]}</p>
        <p className="type-label text-muted">{copy["chat.retention"]}</p>
      </section>

      <aside className="flex flex-col gap-5">
        <section aria-labelledby="side-title" className="rounded-panel border-t-2 border-gold bg-parchment p-6">
          <h2 id="side-title" className="type-section text-peacock">{copy["side.title"]}</h2>
          <p className="type-body mt-2">{copy["side.body"]}</p>
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <Button onClick={() => setForm({ human: false, text: "", open: ++opens.current })}>{copy["side.create"]}</Button>
              <p className="type-label text-muted">{copy["side.create.help"]}</p>
            </div>
            <div className="flex flex-col gap-1">
              <Button variant="secondary" onClick={() => setForm({ human: true, text: "", open: ++opens.current })}>{copy["side.human"]}</Button>
              <p className="type-label text-muted">{copy["side.human.help"]}</p>
            </div>
            <p className="type-label text-muted">{copy["side.both"]}</p>
          </div>
        </section>
        <section aria-labelledby="tickets-title">
          <h2 id="tickets-title" className="type-section text-peacock">{copy["tickets.title"]}</h2>
          {tickets.length === 0 ? <p className="type-body mt-2 text-muted">{copy["tickets.empty"]}</p> : null}
          <ul className="mt-2 flex flex-col gap-3">
            {tickets.map((t) => (
              <li key={t.id} className="rounded-panel border border-field-border p-4">
                <p className="type-label font-semibold uppercase tracking-wider text-madder">{copy[`status.${t.status}`]}</p>
                <h3 className="type-body text-lg font-semibold text-peacock">{t.code}</h3>
                <p className="type-body break-words">{t.subject}</p>
                <p className="type-label text-muted">{[t.context, fill(copy["tickets.priority"], { priority: copy[`priority.${t.priority}`] })].filter(Boolean).join(" · ")}</p>
                <button type="button" onClick={() => setViewing(t.id)} className="type-body mt-1 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">{copy["tickets.view"]}</button>
              </li>
            ))}
          </ul>
          {tickets.length > 0 ? (
            <Link href="/help/tickets" className="type-body mt-2 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">{copy["tickets.all"]}</Link>
          ) : null}
        </section>
      </aside>

      {form ? (
        <TicketForm
          key={form.open}
          copy={copy}
          human={form.human}
          initialText={form.text}
          context={context}
          onClose={() => setForm(null)}
          onDone={(message) => { setForm(null); setNotice(message); router.refresh(); }}
        />
      ) : null}
      {viewed ? <TicketDetail key={viewed.id} ticket={viewed} copy={copy} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

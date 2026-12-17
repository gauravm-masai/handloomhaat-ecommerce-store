"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

type Copy = Record<string, string>;
type Option = { value: string; label: string };
type Step = "form" | "review";

const MAX_BYTES = 3 * 1024 * 1024;
const NEEDS_PHOTO = new Set(["DAMAGED", "WRONG_ITEM"]);

/**
 * The request dialog for one delivered line: choose a remedy and a reason, add a
 * note and a photo, review, then confirm. Everything typed stays in this
 * component, so a failed upload or a refused request never empties the form.
 * The checks here are for convenience; the server checks everything again and
 * the photo's real type and size.
 */
export function StartReturn({
  orderId, itemId, name, meta, startLabel, reviewNote, reasons, remedies, amountLabel, method, pickup, copy,
}: {
  orderId: string; itemId: string; name: string; meta: string;
  startLabel: string;
  /** Said when a support executive must approve before any pickup. */
  reviewNote: string;
  reasons: Option[]; remedies: Option[]; amountLabel: string; method: string; pickup: string; copy: Copy;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>("form");
  const [remedy, setRemedy] = useState(remedies[0].value);
  const [reason, setReason] = useState(reasons[0].value);
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  const open = () => {
    setStep("form");
    setError("");
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();

  function review() {
    if (NEEDS_PHOTO.has(reason) && !file) return setError(copy["err.photoRequired"]);
    if (file && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setError(copy["err.photoType"]);
    if (file && file.size > MAX_BYTES) return setError(copy["err.photoSize"]);
    setError("");
    setStep("review");
  }

  async function send() {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      const form = new FormData();
      form.set("orderId", orderId);
      form.set("itemId", itemId);
      form.set("remedy", remedy);
      form.set("reason", reason);
      form.set("note", note);
      if (file) form.set("evidence", file);
      const response = await fetch("/api/returns", { method: "POST", body: form });
      const result = (await response.json()) as { kind: string; code?: string; reason?: string; errors?: { evidence?: string } };
      if (result.kind === "created" || result.kind === "existing") {
        close();
        router.replace(`/account/returns?${result.kind === "created" ? "done" : "existing"}=${result.code}`);
        router.refresh();
      } else if (result.kind === "signin") {
        router.push("/login?next=/account/returns");
      } else if (result.kind === "upload_failed") {
        setError(copy["err.upload"]);
      } else if (result.kind === "invalid") {
        setStep("form");
        const e = result.errors?.evidence;
        setError(copy[e === "type" ? "err.photoType" : e === "size" ? "err.photoSize" : e === "empty" ? "err.photoEmpty" : "err.photoRequired"]);
      } else if (result.kind === "unavailable") {
        setStep("form");
        setError(copy[`err.${result.reason}`] ?? copy["err.general"]);
        router.refresh();
      } else {
        setError(copy["err.general"]);
      }
    } catch {
      setError(copy["err.general"]);
    } finally {
      setWorking(false);
    }
  }

  const control = "type-body mt-1 min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";
  const label = (value: string, options: Option[]) => options.find((o) => o.value === value)?.label ?? value;

  return (
    <>
      <Button onClick={open}>{startLabel}</Button>
      <dialog ref={dialog} aria-labelledby={`ret-${itemId}`} className="m-auto max-h-[90vh] w-[min(36rem,94vw)] overflow-auto rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60">
        <div className="flex items-start justify-between gap-4">
          <h2 id={`ret-${itemId}`} className="type-section text-peacock">
            {step === "form" ? copy["dialog.title"] : copy["dialog.confirmTitle"]}
          </h2>
          <button type="button" onClick={close} className="type-body min-h-11 text-peacock underline underline-offset-4">
            {copy["dialog.close"]}
          </button>
        </div>
        <h3 className="type-body mt-2 font-semibold">{name}</h3>
        <p className="type-label text-muted">{meta}</p>
        {reviewNote ? <p className="type-body mt-2 rounded-control bg-sage p-3 text-peacock">{reviewNote}</p> : null}

        {step === "form" ? (
          <div className="mt-3">
            <label className="type-body mt-3 block">
              {copy["form.remedy"]}
              <select value={remedy} onChange={(e) => setRemedy(e.target.value)} className={control}>
                {remedies.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="type-body mt-3 block">
              {copy["form.reason"]}
              <select value={reason} onChange={(e) => setReason(e.target.value)} className={control}>
                {reasons.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="type-body mt-3 block">
              {copy["form.note"]}
              <textarea value={note} maxLength={800} onChange={(e) => setNote(e.target.value)} className={`${control} min-h-24`} />
            </label>
            <label className="type-body mt-3 block">
              {copy["form.photo"]}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-describedby={`ret-help-${itemId}`} className={control} />
            </label>
            <p id={`ret-help-${itemId}`} className="type-label mt-1 text-muted">{copy["form.photoHelp"]}</p>
            <p className="type-body mt-3">{copy["form.pickup"].replace("{name}", pickup.split("|")[0]).replace("{address}", pickup.split("|")[1] ?? "")}</p>
          </div>
        ) : (
          <div className="mt-3">
            <p className="type-body">{label(remedy, remedies)} · {label(reason, reasons)}</p>
            {note ? <p className="type-body mt-1 whitespace-pre-wrap break-words">{note}</p> : null}
            {file ? <p className="type-label mt-1 text-muted">{copy["confirm.photo"].replace("{name}", file.name)}</p> : null}
            <p className="type-body mt-3">
              {remedy === "REFUND" ? copy["confirm.refund"].replace("{amount}", amountLabel).replace("{method}", method) : copy["confirm.exchange"]}
            </p>
            <p className="type-body mt-3">{copy["form.pickup"].replace("{name}", pickup.split("|")[0]).replace("{address}", pickup.split("|")[1] ?? "")}</p>
          </div>
        )}

        <p role="alert" className="type-body mt-3 text-error">{error}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {step === "form" ? (
            <Button onClick={review}>{copy["form.review"]}</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setStep("form")} disabled={working}>{copy["form.edit"]}</Button>
              <Button onClick={send} pending={working} pendingLabel={copy["form.sending"]}>{copy["form.confirm"]}</Button>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

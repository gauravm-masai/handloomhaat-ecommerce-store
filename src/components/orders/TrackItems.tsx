"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { cancelItems } from "@/modules/returns/actions";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import type { CancelBlock } from "@/modules/fulfilment/rules";

export type ItemView = {
  id: string;
  name: string;
  eyebrow: string;
  details: string;
  measurements: { label: string; value: string }[] | null;
  /** The craft passport kept with the order. */
  passport: { label: string; value: string }[];
  /** What was paid for the line. */
  amountPaise: number;
  /** The price before any deduction, and what was taken off, so a line paid in full by a coupon reads ₹0 for a reason. */
  listPaise: number;
  deductions: { label: string; paise: number }[];
  quantityLabel: string;
  imageUrl: string | null;
  badge: string;
  cancelled: boolean;
  fixed: boolean;
  cancelBlock: CancelBlock | null;
  /** The refund line already on record, for example "Refund requested". */
  refund: { title: string; body: string } | null;
  helpHref: string;
  /** The returns page, with the request button's words, when this line can be returned or has a request. */
  returnLink: { href: string; label: string } | null;
  /** Writing a review, or reading the one already written, from this delivered line. */
  reviewLink: { href: string; label: string } | null;
};

type Copy = Record<string, string>;
type Dialog = { ids: string[]; amount: number } | null;

/**
 * The lines of an order, with their cancel buttons and the confirmation dialog.
 * The dialog shows the exact lines and the expected refund; the server checks
 * everything again when Confirm is pressed and may refuse. Focus returns to the
 * button that opened the dialog, and the shopper's page is refreshed afterwards.
 */
export function TrackItems({ orderId, items, canCancelAll, method, copy }: { orderId: string; items: ItemView[]; canCancelAll: boolean; method: string; copy: Copy }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Dialog>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [working, setWorking] = useState(false);
  const [refused, setRefused] = useState(false);

  const start = (ids: string[]) => {
    setOpen({ ids, amount: items.filter((i) => ids.includes(i.id)).reduce((s, i) => s + i.amountPaise, 0) });
    setError("");
    setRefused(false);
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();

  async function confirm() {
    if (!open || working) return;
    setWorking(true);
    setError("");
    try {
      const result = await cancelItems({ orderId, itemIds: open.ids });
      if (result.kind === "cancelled") {
        setNote(copy[result.repeat ? "cancel.repeat" : "cancel.done"]);
        close();
        router.refresh();
      } else if (result.kind === "unavailable") {
        setRefused(true);
        setError(copy[`cancel.unavailable.${result.reason}`]);
        router.refresh();
      } else if (result.kind === "signin") {
        router.push(`/login?next=/account/orders/${orderId}`);
      } else {
        setError(copy["cancel.error"]);
      }
    } catch {
      setError(copy["cancel.error"]);
    } finally {
      setWorking(false);
    }
  }

  const chosen = open ? items.filter((i) => open.ids.includes(i.id)) : [];

  return (
    <section aria-labelledby="track-items">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="track-items" className="type-section text-peacock">
          {copy.items}
        </h2>
        {canCancelAll ? (
          <button type="button" onClick={() => start(items.map((i) => i.id))} className="type-body min-h-11 text-peacock underline underline-offset-4">
            {copy["cancel.all"]}
          </button>
        ) : null}
      </div>
      {note ? (
        <p role="status" className="type-body mt-3 rounded-control border border-peacock bg-sage p-3 text-peacock">
          {note}
        </p>
      ) : null}
      <ul className="mt-3 flex flex-col divide-y divide-sage border-y border-sage">
        {items.map((item) => (
          <li key={item.id} className="grid grid-cols-[6rem_1fr] gap-4 py-5 sm:grid-cols-[8rem_1fr] sm:gap-5">
            <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
              {item.imageUrl ? <Image src={item.imageUrl} alt="" fill sizes="8rem" className="object-cover" /> : null}
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="type-label font-semibold uppercase tracking-wider text-madder">{item.eyebrow}</p>
              <h3 className="type-body text-lg font-semibold text-peacock">{item.name}</h3>
              <p className="type-label text-muted">{item.details}</p>
              {item.measurements ? (
                <div className="type-label mt-1">
                  <p className="font-semibold">{copy["line.measurements"]}</p>
                  <ul className="mt-1 grid gap-x-6 gap-y-0.5 text-muted sm:grid-cols-2">
                    {item.measurements.map((m) => (
                      <li key={m.label}>
                        {m.label}: {m.value}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {item.passport.length ? (
                <details className="type-label">
                  <summary className="min-h-11 cursor-pointer py-3 font-semibold text-peacock">{copy.passport}</summary>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pb-2">
                    {item.passport.map((row) => (
                      <div key={row.label} className="contents">
                        <dt className="font-semibold">{row.label}</dt>
                        <dd className="text-muted">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ) : null}
              {item.deductions.length > 0 ? (
                <dl className="type-body mt-1 max-w-xs">
                  <div className="flex justify-between gap-4">
                    <dt>{copy["line.price"]}</dt>
                    <dd className="tabular-nums">{formatInr(item.listPaise)}</dd>
                  </div>
                  {item.deductions.map((d) => (
                    <div key={d.label} className="flex justify-between gap-4 text-muted">
                      <dt>{d.label}</dt>
                      <dd className="tabular-nums">−{formatInr(d.paise)}</dd>
                    </div>
                  ))}
                  <div className="mt-1 flex justify-between gap-4 border-t border-field-border pt-1 font-semibold">
                    <dt>{copy["line.paid"]}</dt>
                    <dd className="tabular-nums">{formatInr(item.amountPaise)}</dd>
                  </div>
                  <div className="type-label text-muted">{item.quantityLabel}</div>
                </dl>
              ) : (
                <p className="type-body">{formatInr(item.amountPaise)} · {item.quantityLabel}</p>
              )}
              <p>
                <span className="type-label inline-block rounded-control bg-sage px-2.5 py-1 text-peacock">{item.badge}</span>
              </p>
              {item.fixed ? <p className="type-label text-muted">{copy["line.fixed"]}</p> : null}
              {item.refund ? (
                <div className="type-label mt-2 rounded-control border border-field-border p-3">
                  <p className="font-semibold">{item.refund.title}</p>
                  <p className="text-muted">{item.refund.body}</p>
                </div>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                {item.cancelBlock === null ? (
                  <button type="button" onClick={() => start([item.id])} className="type-body min-h-11 text-peacock underline underline-offset-4">
                    {copy["cancel.item"]}
                  </button>
                ) : null}
                {item.returnLink ? (
                  <Link href={item.returnLink.href} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                    {item.returnLink.label}
                  </Link>
                ) : null}
                {item.reviewLink ? (
                  <Link href={item.reviewLink.href} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                    {item.reviewLink.label}
                  </Link>
                ) : null}
                <Link href={item.helpHref} className="type-body inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
                  {copy["line.help"]}
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        onClose={() => setOpen(null)}
        className="m-auto w-[min(36rem,94vw)] rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="cancel-title" className="type-section text-peacock">
            {refused ? copy["cancel.unavailable.title"] : copy["dialog.title"]}
          </h2>
          <button type="button" onClick={close} className="type-body min-h-11 text-peacock underline underline-offset-4">
            {copy["dialog.close"]}
          </button>
        </div>
        {refused ? null : (
          <>
            <ul className="mt-3">
              {chosen.map((i) => (
                <li key={i.id} className="type-body py-1">
                  {i.name} · {formatInr(i.amountPaise)}
                </li>
              ))}
            </ul>
            <p className="type-body mt-3">{(copy["dialog.refund"] ?? "").replace("{amount}", formatInr(open?.amount ?? 0)).replace("{method}", method)}</p>
          </>
        )}
        <p role="alert" className="type-body mt-3 text-error">
          {error}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          {refused ? null : (
            <Button onClick={confirm} pending={working} pendingLabel={copy["cancel.working"]}>
              {copy["dialog.confirm"]}
            </Button>
          )}
          <Button variant="secondary" onClick={close}>
            {copy["dialog.keep"]}
          </Button>
        </div>
      </dialog>
    </section>
  );
}

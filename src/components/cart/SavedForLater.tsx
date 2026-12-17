"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { formatInr } from "@/lib/money";
import { makeTranslate } from "@/lib/translate";
import { moveSavedToBag, removeFromWishlist } from "@/modules/wishlist/actions";
import type { WishlistEntry } from "@/modules/wishlist/service";

type Saved = Extract<WishlistEntry, { hidden: false }>;

/**
 * The wireframe's "Saved for later": the shopper's wishlist, shown under the bag.
 * A piece that already has its size and choices (anything saved from the bag) moves
 * across in one press; one that still needs a choice opens its page. Prices and rules
 * are decided on the server; a changed price is shown and must be confirmed.
 */
export function SavedForLater({ entries, copy, total, max }: { entries: Saved[]; copy: Record<string, string>; total: number; max: number }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  /** Prices the server reported after the one on screen: the next press confirms them. */
  const [revised, setRevised] = useState<Record<string, number>>({});

  function move(entry: Saved) {
    const only = entry.choices.length === 1 ? entry.choices[0] : null;
    if (!only) return;
    setBusyId(entry.id);
    setError("");
    setMessage("");
    start(async () => {
      try {
        const result = await moveSavedToBag({ id: entry.id, sku: only.sku, expectedPaise: revised[entry.id] ?? only.unitPaise });
        if (result.ok) setMessage(t("saved.moved", { name: entry.name }));
        else if (result.reason === "signin") router.push("/login?next=/cart");
        else if (result.reason === "price" && "unitPaise" in result) {
          setRevised((r) => ({ ...r, [entry.id]: result.unitPaise }));
          setError(t("saved.price", { price: formatInr(result.unitPaise) }));
        } else setError(t(result.reason === "limit" ? "qty.max" : "error.update", { max }));
      } catch {
        setError(t("error.update"));
      }
      setBusyId(null);
    });
  }

  function remove(entry: Saved) {
    setBusyId(entry.id);
    setError("");
    setMessage("");
    start(async () => {
      try {
        const result = await removeFromWishlist({ id: entry.id });
        if (result.ok) setMessage(t("saved.removed", { name: entry.name }));
        else setError(t("error.update"));
      } catch {
        setError(t("error.update"));
      }
      setBusyId(null);
    });
  }

  return (
    <section id="saved" aria-labelledby="saved-heading" className="mt-12">
      <h2 id="saved-heading" className="type-section text-peacock">
        {t("saved.heading", { n: total })}
      </h2>
      <div role="status" className="type-body mt-2 empty:hidden">
        {message}
      </div>
      <div role="alert" className="type-body mt-2 font-medium text-error empty:hidden">
        {error}
      </div>
      {entries.length === 0 ? (
        <p className="type-body mt-3 text-muted">{t("saved.empty")}</p>
      ) : (
        <ul aria-busy={pending || undefined} className="mt-4 flex flex-col divide-y divide-sage border-y border-sage">
          {entries.map((entry) => {
            const ready = !entry.unavailable && entry.choices.length === 1;
            return (
              <li key={entry.id} className="grid grid-cols-[5rem_1fr] gap-4 py-4 sm:grid-cols-[6rem_1fr]">
                <Link href={entry.href} aria-hidden tabIndex={-1} className="relative block aspect-[4/5] overflow-hidden rounded-panel bg-sage">
                  {entry.image ? <Image src={entry.image.url} srcSet={entry.image.srcSet} alt="" fill sizes="6rem" className="object-cover" /> : null}
                </Link>
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="type-label font-semibold uppercase tracking-wider text-madder">{[entry.weave, entry.state].filter(Boolean).join(" · ")}</p>
                  <div className="flex flex-wrap items-start justify-between gap-x-4">
                    <h3 className="type-body font-semibold">
                      <Link href={entry.href} className="text-ink no-underline hover:underline">
                        {entry.name}
                      </Link>
                    </h3>
                    <p className="type-body font-semibold tabular-nums">
                      {entry.priceFrom ? `${t("line.from")} ` : ""}
                      {formatInr((revised[entry.id] ?? entry.unitPaise) * entry.quantity)}
                    </p>
                  </div>
                  <p className="type-label text-muted">
                    {[entry.fabric, entry.colour, entry.size ? t("line.size", { value: entry.size }) : "", entry.stitching ? t("line.stitching", { details: entry.stitching }) : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {entry.unavailable ? (
                    <p className="type-label font-medium text-error">{t("saved.unavailable")}</p>
                  ) : entry.wasPaise !== null ? (
                    <p className="type-label font-medium text-madder">{t("line.priceChanged", { was: formatInr(entry.wasPaise), now: formatInr(entry.unitPaise) })}</p>
                  ) : null}
                  <div className="mt-1 flex flex-wrap items-center gap-4">
                    {ready ? (
                      <Button variant="secondary" aria-label={t("saved.move.aria", { name: entry.name })} onClick={() => move(entry)} pending={pending && busyId === entry.id}>
                        {t("saved.move")}
                      </Button>
                    ) : !entry.unavailable ? (
                      <Link href={entry.href} className="type-body inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4">
                        {t("saved.choose")}
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      disabled={pending && busyId === entry.id}
                      aria-label={t("saved.remove.aria", { name: entry.name })}
                      onClick={() => remove(entry)}
                      className="type-body min-h-11 font-medium text-peacock underline underline-offset-4 disabled:opacity-60"
                    >
                      {t("saved.remove")}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/account/wishlist" className="type-body mt-3 inline-flex min-h-11 items-center font-medium text-peacock underline underline-offset-4">
        {t("saved.all")}
      </Link>
    </section>
  );
}

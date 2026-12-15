"use client";

import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import { pluralise } from "@/lib/plural";
import { makeTranslate } from "@/lib/translate";
import type { Picture } from "@/modules/storefront/picture";
import { addLookToBag } from "@/modules/lookbook/actions";
import { pickHref, subtotalPaise } from "@/modules/editorial/rules";

export type BuilderPiece = {
  code: string;
  name: string;
  href: string;
  optional: boolean;
  fabric: string | null;
  colour: string | null;
  detail: Picture | null;
  variants: { sku: string; size: string; pricePaise: number }[];
};

type Choice = { on: boolean; sku: string };

/**
 * The pieces of one look with a checkbox, a size and a live subtotal. The choices
 * live here only until they are sent: the server checks each piece, size and price
 * again, and adds every selected piece or none.
 */
export function LookBuilder({ slug, path, bagHref, pieces, initial, copy }: { slug: string; path: string; bagHref: string; pieces: BuilderPiece[]; initial: Record<string, Choice>; copy: Record<string, string> }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [choices, setChoices] = useState<Record<string, Choice>>(initial);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const selects = useRef<Record<string, HTMLSelectElement | null>>({});
  const id = useId();

  const sized = (p: BuilderPiece) => p.variants.some((v) => v.size !== "");
  const priceOf = (p: BuilderPiece) => (p.variants.find((v) => v.sku === choices[p.code]?.sku) ?? p.variants[0]).pricePaise;
  const chosen = pieces.filter((p) => choices[p.code]?.on);
  const total = subtotalPaise(chosen.map((p) => ({ pricePaise: priceOf(p) })));

  const set = (code: string, change: Partial<Choice>) => {
    setChoices((c) => ({ ...c, [code]: { ...c[code], ...change } }));
    setMessage(null);
  };

  function add() {
    if (chosen.length === 0) return setMessage({ kind: "error", text: t("error.empty") });
    const missing = chosen.find((p) => sized(p) && !choices[p.code].sku);
    if (missing) {
      setMessage({ kind: "error", text: t("error.size", { name: missing.name }) });
      selects.current[missing.code]?.focus();
      return;
    }
    start(async () => {
      const result = await addLookToBag({
        slug,
        picks: chosen.map((p) => ({ code: p.code, sku: sized(p) ? choices[p.code].sku : null })),
        expectedPaise: total,
      });
      if (result.ok) {
        setMessage({ kind: "success", text: pluralise({ one: t("success.one"), other: t("success.other") }, chosen.length) });
        router.refresh();
      } else if (result.reason === "signin") {
        setMessage({ kind: "error", text: t("error.signin") });
        router.push(`/login?next=${encodeURIComponent(pickHref(path, chosen.map((p) => ({ code: p.code, sku: sized(p) ? choices[p.code].sku : "" }))))}`);
      } else if (result.reason === "price") {
        setMessage({ kind: "error", text: t("error.price", { total: formatInr(result.totalPaise) }) });
        router.refresh();
      } else if (result.reason === "size") {
        setMessage({ kind: "error", text: t("error.size", { name: pieces.find((p) => p.code === result.code)?.name ?? "" }) });
      } else {
        setMessage({ kind: "error", text: t(`error.${result.reason === "empty" ? "empty" : result.reason}`) });
      }
    });
  }

  return (
    <div>
      <ul className="m-0 list-none p-0">
        {pieces.map((p) => {
          const choice = choices[p.code];
          const selectId = `${id}-${p.code}`;
          return (
            <li key={p.code} className="grid grid-cols-[5rem_1fr] gap-4 border-t border-field-border py-4">
              <div className="relative aspect-[4/5] overflow-hidden rounded-control bg-sage">
                {p.detail ? <Image src={p.detail.url} srcSet={p.detail.srcSet} alt="" fill sizes="80px" className="object-cover" /> : null}
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {p.optional ? (
                    <label className="type-body flex min-h-11 items-center gap-2">
                      <input type="checkbox" checked={choice.on} onChange={(e) => set(p.code, { on: e.target.checked })} className="size-5 accent-peacock" />
                      {t("include")}
                    </label>
                  ) : (
                    <span />
                  )}
                  <b className="type-body">{formatInr(priceOf(p))}</b>
                </div>
                <h3 className="type-body font-semibold">
                  <Link href={p.href} className="text-peacock underline underline-offset-4">
                    {p.name}
                  </Link>
                </h3>
                <p className="type-label text-muted">{[p.fabric, p.colour].filter(Boolean).join(" · ")}</p>
                {sized(p) ? (
                  <div className="mt-1 flex items-center gap-2">
                    <label htmlFor={selectId} className="type-label font-semibold">
                      {t("size.label")}
                    </label>
                    <select
                      id={selectId}
                      ref={(el) => {
                        selects.current[p.code] = el;
                      }}
                      value={choice.sku}
                      onChange={(e) => set(p.code, { sku: e.target.value })}
                      className="type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-1 text-ink"
                    >
                      <option value="">{t("size.placeholder")}</option>
                      {p.variants.map((v) => (
                        <option key={v.sku} value={v.sku}>
                          {v.size}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-panel bg-sage p-4" data-surface="sage">
        <div aria-live="polite" aria-atomic="true">
          <p className="type-label text-ink">{pluralise({ one: t("selected.one"), other: t("selected.other") }, chosen.length)}</p>
          <p className="type-label font-semibold text-ink">{t("subtotal")}</p>
          <p className="type-price text-peacock">{formatInr(total)}</p>
        </div>
        <Button onClick={add} pending={pending} pendingLabel={t("adding")}>
          {t("add")}
        </Button>
      </div>

      <div role={message?.kind === "error" ? "alert" : "status"} className="type-body mt-3 min-h-6">
        {message ? <span className={message.kind === "error" ? "text-error" : "text-success"}>{message.text}</span> : null}
        {message?.kind === "success" ? (
          <>
            {" "}
            <Link href={bagHref} className="font-semibold text-peacock underline underline-offset-4">
              {t("success.bag")}
            </Link>
          </>
        ) : null}
      </div>
    </div>
  );
}

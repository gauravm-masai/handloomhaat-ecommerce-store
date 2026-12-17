"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatInr } from "@/lib/money";
import { makeTranslate } from "@/lib/translate";
import { addToBag } from "@/modules/cart/actions";
import { isShade } from "@/modules/cart/shade";
import { quoteProduct } from "@/modules/pricing/actions";
import { loadTryOnItem, setTryOnConsent } from "@/modules/tryon/actions";
import type { TryOnChoice, TryOnItem } from "@/modules/tryon/service";

/** The photo stays in the tab this long at most. */
const SESSION_MS = 15 * 60_000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const STITCH_FIELDS = [
  ["designs", "stitching.design"],
  ["necklines", "stitching.neckline"],
  ["sleeves", "stitching.sleeves"],
  ["linings", "stitching.lining"],
] as const;
const selectClass = "type-body min-h-11 w-full rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

export type TryOnOptions = { sku: string; colour: string; stitching: boolean; stitch: Record<string, string> };

/** The product's own first values, replaced by what was carried over from the product page when still offered. */
function optionsFor(item: TryOnItem, wanted?: TryOnOptions) {
  const variant = item.variants.find((v) => v.sku === wanted?.sku) ?? item.variants[0];
  const colour = wanted?.colour ?? "";
  const custom = item.customColours && (item.customColours.includes(colour) || isShade(colour)) ? colour : "";
  const stitch = Object.fromEntries(
    STITCH_FIELDS.map(([key]) => {
      const offered = item.stitching?.[key] ?? [];
      const chosen = wanted?.stitch[key] ?? "";
      return [key, offered.includes(chosen) ? chosen : (offered[0] ?? "")];
    }),
  );
  return { sku: variant.sku, custom, stitching: Boolean(wanted?.stitching && item.stitching), stitch };
}

/** Shrinks the chosen file in the browser, which also drops its camera and place details. */
async function shrink(file: File): Promise<Blob> {
  if (!TYPES.includes(file.type) || file.size > MAX_FILE_BYTES) throw new Error("file");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const tooSmall = bitmap.width < 320 || bitmap.height < 480;
  const context = canvas.getContext("2d");
  context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  if (!context || tooSmall) throw new Error("file");
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("file"))), "image/jpeg", 0.88));
}

export function TryOnStudio({
  copy,
  firstItem,
  choices,
  initial,
  viewer,
  allowance,
  days,
  available,
}: {
  copy: Record<string, string>;
  firstItem: TryOnItem;
  choices: TryOnChoice[];
  initial: TryOnOptions;
  viewer: string;
  allowance: { left: number; limit: number };
  /** Days each kind of customisation adds to delivery, from the settings. */
  days: { stitching: number; customColour: number };
  available: boolean;
}) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [item, setItem] = useState(firstItem);
  const [options, setOptions] = useState(() => optionsFor(firstItem, initial));
  const [agreed, setAgreed] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [result, setResult] = useState("");
  const [left, setLeft] = useState(allowance.left);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  /** The last price the server gave, and the choices it was for. */
  const [quoted, setQuoted] = useState({ key: "", total: 0, date: "" });
  /** What each customisation costs on the chosen piece, whether or not it is selected. */
  const [fees, setFees] = useState({ key: "", stitching: 0, colour: 0 });
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  /** Moves on whenever the inputs change, so a late answer is thrown away. */
  const version = useRef(0);
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const variant = item.variants.find((v) => v.sku === options.sku) ?? item.variants[0];
  const colourName = options.custom || variant.colour;

  /** Drop the preview and stop waiting for one that is on its way. */
  const discard = useCallback(() => {
    version.current += 1;
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setResult("");
  }, []);
  const clearPhoto = useCallback(() => {
    discard();
    setPhoto((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }, [discard]);
  const endSession = useCallback(
    (message: string) => {
      clearPhoto();
      setAgreed(false);
      setError("");
      setStatus(message);
    },
    [clearPhoto],
  );

  // Leaving the page ends the session; so does a quarter of an hour.
  useEffect(() => {
    const leave = () => clearPhoto();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [clearPhoto]);
  useEffect(() => {
    if (!photo) return;
    const timer = setTimeout(() => endSession(t("expired")), SESSION_MS);
    return () => clearTimeout(timer);
  }, [photo, endSession, t]);
  useEffect(() => {
    if (result) heading.current?.focus();
  }, [result]);

  // The price is the server's, asked again whenever a paid choice changes.
  const { sku, stitching, custom } = options;
  const priceKey = [item.slug, sku, stitching, Boolean(custom)].join("|");
  const total = quoted.key === priceKey ? quoted.total : null;
  useEffect(() => {
    let current = true;
    quoteProduct({ slug: item.slug, sku, stitching, customColour: Boolean(custom) })
      .then((q) => current && q.ok && setQuoted({ key: [item.slug, sku, stitching, Boolean(custom)].join("|"), total: q.quote.totalPaise, date: q.delivery.label }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [item.slug, sku, stitching, custom]);

  // Each charge is shown before it is chosen, so the shopper sees what ticking or picking adds.
  const offersStitching = Boolean(item.stitching);
  const offersColour = Boolean(item.customColours);
  useEffect(() => {
    if (!offersStitching && !offersColour) return;
    let current = true;
    quoteProduct({ slug: item.slug, sku, stitching: offersStitching, customColour: offersColour })
      .then((q) => current && q.ok && setFees({ key: `${item.slug}|${sku}`, stitching: q.quote.stitchingPaise, colour: q.quote.customColourPaise }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [item.slug, sku, offersStitching, offersColour]);
  const feesReady = fees.key === `${item.slug}|${sku}`;
  const stitchingNote = feesReady ? t("stitching.fee", { fee: formatInr(fees.stitching), days: days.stitching }) : "";
  const colourNote = feesReady ? t("custom.fee", { fee: formatInr(fees.colour), days: days.customColour }) : "";

  function change(next: Partial<typeof options>) {
    // Only the saree and its colour are drawn; stitching choices leave the preview alone.
    if (next.sku !== undefined || next.custom !== undefined) discard();
    setOptions((o) => ({ ...o, ...next }));
    setAdded(false);
    setError("");
    setStatus("");
  }

  async function choose(slug: string) {
    if (slug === item.slug) return;
    discard();
    setError("");
    setAdded(false);
    const next = await loadTryOnItem(slug).catch(() => null);
    if (!next) return setError(t("error.ineligible"));
    setItem(next);
    setOptions(optionsFor(next));
    setStatus(t("switched", { name: next.name }));
  }

  async function consent(on: boolean) {
    setError("");
    setStatus("");
    setAgreed(on);
    if (!on) clearPhoto();
    const saved = await setTryOnConsent(on).catch(() => false);
    if (!saved && on) {
      setAgreed(false);
      setError(t("error.consent"));
    }
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    clearPhoto();
    setError("");
    setStatus("");
    try {
      const blob = await shrink(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError(t("error.photo"));
    }
  }

  async function preview() {
    if (!photo || !agreed || busy) return;
    discard();
    const mark = version.current;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setStatus(t("working"));
    const form = new FormData();
    form.set("photo", photo.blob, "photo.jpg");
    for (const [key, value] of Object.entries({ slug: item.slug, sku, customColour: custom, requestKey: crypto.randomUUID(), viewer, consent: "yes" }))
      form.set(key, value);
    try {
      const response = await fetch("/api/try-on", { method: "POST", body: form, signal: controller.signal });
      const answer = await response.json();
      if (mark !== version.current) return;
      setBusy(false);
      if (answer.kind === "preview") {
        setResult(answer.image);
        setLeft(answer.left);
        setStatus(t("ready"));
        return;
      }
      if (["signin", "underage", "expired"].includes(answer.kind)) return endSession(t("error.session"));
      if (answer.kind === "limit") setLeft(0);
      setStatus("");
      setError(t(`error.${answer.kind}`));
    } catch {
      if (mark !== version.current) return;
      setBusy(false);
      setStatus("");
      setError(t("error.unavailable"));
    }
  }

  function cancel() {
    discard();
    setStatus(t("cancelled"));
  }

  const fileName = `handloomhaat-${item.slug}-preview.jpg`;
  function download() {
    const link = document.createElement("a");
    link.href = result;
    link.download = fileName;
    link.click();
  }
  async function share() {
    try {
      const file = new File([await (await fetch(result)).blob()], fileName, { type: "image/jpeg" });
      if (!navigator.canShare?.({ files: [file] })) return setStatus(t("share.unavailable"));
      await navigator.share({ files: [file] });
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setStatus(t("share.unavailable"));
    }
  }

  async function add() {
    setError("");
    setAdded(false);
    setAdding(true);
    // Only the product and its options are sent. No picture goes with them.
    const outcome = await addToBag({ slug: item.slug, sku, stitching: stitching ? options.stitch : null, customColour: custom || null, quantity: 1 }).catch(() => null);
    setAdding(false);
    if (outcome?.ok) setAdded(true);
    else setError(t(outcome?.reason === "limit" ? "error.max" : "error.add"));
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[48%_46%] lg:justify-between">
      <div className="flex min-w-0 flex-col gap-4">
        <figure className="relative overflow-hidden rounded-panel bg-parchment">
          {/* A preview is a data address and a catalogue picture is already sized, so neither needs the image service. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result || item.picture?.url} alt={result ? t("result.alt", { name: item.name }) : (item.picture?.alt ?? "")} className="aspect-[4/5] w-full object-contain" />
          <figcaption className="type-label absolute left-3 top-3 rounded-control bg-ivory px-3 py-1 font-semibold">
            {result ? t("result.label") : t("selected")}
          </figcaption>
        </figure>
        {choices.length > 1 ? (
          <div role="group" aria-label={t("choose")} className="flex flex-wrap items-center gap-2">
            {choices.map((c) => (
              <button
                key={c.slug}
                type="button"
                aria-pressed={c.slug === item.slug}
                onClick={() => choose(c.slug)}
                className={cn("rounded-control border-2 p-1", c.slug === item.slug ? "border-tobacco" : "border-transparent")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.picture?.url} alt={c.name} className="h-20 w-16 object-cover" />
              </button>
            ))}
            <span className="type-label text-muted">{t("choose")}</span>
          </div>
        ) : null}
        <div>
          <h2 className="type-section text-peacock">
            <Link href={`/products/${item.slug}?variant=${sku}`}>{item.name}</Link>
          </h2>
          <p className="type-body">{[item.weave, item.state, colourName].filter(Boolean).join(" · ")}</p>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <p className="type-label text-muted">{t("quota", { left, limit: allowance.limit })}</p>
        <h1 ref={heading} tabIndex={-1} className="type-page-title text-peacock">
          {t("title")}
        </h1>
        <p className="type-body">{t("advice")}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          {item.variants.length > 1 ? (
            <label className="type-label flex flex-col gap-1 font-medium">
              {t("variant")}
              <select value={sku} onChange={(e) => change({ sku: e.target.value })} className={selectClass}>
                {item.variants.map((v) => (
                  <option key={v.sku} value={v.sku}>
                    {[v.colour, v.size].filter(Boolean).join(" · ") || item.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {item.customColours ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="type-label font-medium">{t("custom")}</legend>
            <p className="type-label text-muted">{colourNote ? `${colourNote} ${t("custom.made")}` : t("custom.made")}</p>
            <div role="radiogroup" aria-label={t("custom")} className="flex flex-wrap gap-3">
              {[
                { value: "", label: t("custom.none"), swatch: item.picture?.url },
                ...(isShade(custom) ? [{ value: custom, label: custom, swatch: undefined }] : []),
                ...item.customColours.filter((c) => c !== variant.colour).map((c) => ({ value: c, label: c, swatch: item.swatches[c] })),
              ].map((o) => (
                <button
                  key={o.value || "none"}
                  type="button"
                  role="radio"
                  aria-checked={custom === o.value}
                  onClick={() => change({ custom: o.value })}
                  className="flex w-20 flex-col items-center gap-1 rounded-control p-1 text-center focus-visible:outline-2 focus-visible:outline-peacock"
                >
                  <span
                    aria-hidden="true"
                    style={isShade(o.value) ? { backgroundColor: o.value } : undefined}
                    className={cn("relative grid size-12 place-items-center overflow-hidden rounded-full border-2 bg-sage", custom === o.value ? "border-peacock ring-2 ring-peacock ring-offset-2" : "border-taupe")}
                  >
                    {o.swatch ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a small catalogue picture
                      <img src={o.swatch} alt="" className="size-full object-cover" />
                    ) : !isShade(o.value) ? (
                      <span className="type-label font-semibold text-ink">{o.label.slice(0, 1)}</span>
                    ) : null}
                  </span>
                  <span className="type-label text-ink">{o.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        {item.stitching ? (
          <fieldset className="flex flex-col gap-3 rounded-panel border border-sage p-4">
            <label className="type-body flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" checked={stitching} onChange={(e) => change({ stitching: e.target.checked })} className="size-5 accent-peacock" />
              {t("stitching.label")}
            </label>
            {stitchingNote ? <p className="type-label font-medium text-ink">{stitchingNote}</p> : null}
            <p className="type-label text-muted">{t("stitching.note")}</p>
            {stitching ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {STITCH_FIELDS.map(([key, label]) =>
                  item.stitching && item.stitching[key].length > 0 ? (
                    <label key={key} className="type-label flex flex-col gap-1 font-medium">
                      {t(label)}
                      <select value={options.stitch[key]} onChange={(e) => change({ stitch: { ...options.stitch, [key]: e.target.value } })} className={selectClass}>
                        {item.stitching[key].map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null,
                )}
              </div>
            ) : null}
          </fieldset>
        ) : null}

        {!available ? (
          <p role="alert" className="type-body rounded-panel bg-sage p-4">{t("error.unavailable")}</p>
        ) : (
          <>
            <p className="type-body rounded-panel bg-parchment p-4">{t("data")}</p>
            <label className="type-body flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={agreed} onChange={(e) => void consent(e.target.checked)} className="mt-1 size-5 shrink-0 accent-peacock" />
              {t("consent")}
            </label>
            <p className="type-label text-muted">{t("consent.saved")}</p>
            <label className={cn("type-label flex flex-col gap-2 rounded-panel border border-dashed border-field-border p-4 font-medium", !agreed && "opacity-60")}>
              {photo ? t("photo.replace") : t("photo.choose")}
              <input type="file" accept={TYPES.join(",")} disabled={!agreed} onChange={(e) => void pick(e)} className="min-h-11" />
              <span className="font-normal text-muted">{t("photo.help")}</span>
            </label>
            {photo ? (
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt={t("photo.alt")} className="h-32 rounded-control" />
                <Button variant="secondary" onClick={() => { clearPhoto(); setStatus(""); }}>
                  {t("photo.remove")}
                </Button>
              </div>
            ) : null}
            {left === 0 ? <p className="type-body rounded-panel bg-sage p-4">{t("error.limit")}</p> : null}
            <div className="flex gap-3">
              <Button onClick={preview} disabled={!photo || !agreed || left === 0} pending={busy} pendingLabel={t("working.short")} className="flex-1">
                {t("go")}
              </Button>
              {busy ? (
                <Button variant="secondary" onClick={cancel}>
                  {t("cancel")}
                </Button>
              ) : null}
            </div>
          </>
        )}

        <p role="alert" className="type-body font-medium text-error empty:hidden">{error}</p>
        <p role="status" className="type-body empty:hidden">{status}</p>

        {result ? (
          <div className="flex flex-col gap-3">
            <p className="type-label text-muted">{t("result.note")}</p>
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={download}>{t("download")}</Button>
              <Button variant="secondary" onClick={share}>{t("share")}</Button>
              <Button variant="secondary" onClick={() => endSession(t("ended"))}>{t("end")}</Button>
            </div>
          </div>
        ) : null}

        {quoted.key === priceKey && quoted.date ? (
          <p className="type-label text-ink">
            {t("delivery", { date: quoted.date })}
            {stitching || custom ? ` ${t("delivery.extra", { days: (stitching ? days.stitching : 0) + (custom ? days.customColour : 0) })}` : ""}
          </p>
        ) : null}
        <Button variant={result ? "primary" : "secondary"} onClick={add} pending={adding} disabled={total === null} className="w-full">
          {total === null ? t("add") : `${t("add")} · ${formatInr(total)}`}
        </Button>
        <div role="status" className="type-body flex flex-wrap items-center justify-between gap-2 rounded-panel bg-sage p-3 empty:hidden">
          {added ? (
            <>
              <span>{t("added")}</span>
              <Link href="/cart" className="font-semibold text-peacock underline underline-offset-4">{t("viewBag")}</Link>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

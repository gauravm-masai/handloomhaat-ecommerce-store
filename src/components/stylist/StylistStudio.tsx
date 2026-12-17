"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CatalogImage as Image } from "@/components/ui/CatalogImage";
import { HeartButton } from "@/components/wishlist/HeartButton";
import { makeTranslate } from "@/lib/translate";
import { addToBag } from "@/modules/cart/actions";
import { setAiConsent } from "@/modules/ai/actions";
import { addLookToBag } from "@/modules/stylist/actions";
import { PREF_KEYS, type Prefs } from "@/modules/stylist/rules";
import type { StylistAnchor, StylistCard, StylistInput, StylistResult } from "@/modules/stylist/service";
import { emptyConversation, recall, remember, type Conversation } from "./memory";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
type PhotoKind = NonNullable<StylistInput["photoKind"]>;

/** Shrinks the chosen file in the browser, which also drops its camera and place details. */
async function shrink(file: File): Promise<Blob> {
  if (!TYPES.includes(file.type) || file.size > MAX_FILE_BYTES) throw new Error("file");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("file"))), "image/jpeg", 0.88));
}

export function StylistStudio({
  copy,
  viewer,
  anchor,
  allowance,
  aiConsent,
  available,
}: {
  copy: Record<string, string>;
  viewer: string;
  anchor: StylistAnchor | null;
  allowance: { left: number; limit: number };
  aiConsent: boolean;
  available: boolean;
}) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  // Memory is empty on the server and on a first load, so both draw the same page.
  const [talk, setTalk] = useState<Conversation>(() => {
    const held = recall(viewer);
    return anchor && held.anchor?.slug !== anchor.slug ? { ...held, anchor } : held;
  });
  const [text, setText] = useState(() => (anchor ? t("style.prompt", { name: anchor.name }) : ""));
  const [left, setLeft] = useState(allowance.left);
  const [limit, setLimit] = useState(allowance.limit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [photo, setPhoto] = useState<{ kind: PhotoKind; blob: Blob; url: string } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [aiAllowed, setAiAllowed] = useState(aiConsent);
  const request = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  /** The message and its key, so pressing Send again after a failure is not counted twice. */
  const attempt = useRef({ text: "", key: "" });

  // Leaving the page stops waiting for an answer.
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [talk.messages.length, busy]);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );

  function keep(next: Conversation) {
    remember(next);
    setTalk(next);
  }

  async function send(message: string, mode: StylistInput["mode"] = "ask", prefs: Prefs = talk.prefs, anchored = talk.anchor) {
    if (busy) return;
    setError("");
    setNotice("");
    if (mode === "ask" && !message && !photo) return;
    if (mode === "ask" && !aiAllowed) return setError(t("error.aiConsent"));
    if (mode === "ask" && photo && !agreed) return setError(t("error.consent"));
    if (attempt.current.text !== message || !attempt.current.key) attempt.current = { text: message, key: crypto.randomUUID() };

    const data: StylistInput = {
      mode,
      text: mode === "ask" ? message : "",
      prefs,
      history: talk.messages.filter((m) => m.from === "you").map((m) => m.text).slice(-6),
      anchor: anchored?.slug ?? null,
      shown: talk.cards.map((c) => c.code),
      requestKey: mode === "ask" ? attempt.current.key : crypto.randomUUID(),
      viewer,
      ...(mode === "ask" && photo ? { photoKind: photo.kind, consent: "yes" as const } : {}),
    };
    const form = new FormData();
    form.set("data", JSON.stringify(data));
    if (mode === "ask" && photo) form.set("photo", photo.blob, "photo.jpg");

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const response = await fetch("/api/stylist", { method: "POST", body: form, signal: controller.signal });
      const result = (await response.json()) as StylistResult;
      if (result.kind !== "answer") {
        if (result.kind === "aiConsent") setAiAllowed(false);
        setError(result.kind === "limit" ? t("error.limit", { limit: result.limit }) : t(`error.${result.kind}`));
        return;
      }
      attempt.current = { text: "", key: "" };
      setLeft(result.left);
      setLimit(result.limit);
      const said = mode === "ask" ? [{ from: "you" as const, text: message || t(`photo.${photo!.kind}`) }] : [];
      keep({
        ...talk,
        anchor: anchored,
        messages: [...talk.messages, ...said, { from: "stylist", text: result.reply }],
        prefs: result.prefs,
        // An off-topic answer keeps what was on screen.
        cards: result.cards.length || mode === "filter" ? result.cards : talk.cards,
        look: result.cards.length || mode === "filter" ? result.look : talk.look,
        total: result.cards.length || mode === "filter" ? result.total : talk.total,
      });
      if (mode === "ask") {
        setText("");
        setPhoto(null);
        setAgreed(false);
      }
    } catch {
      if (!controller.signal.aborted) setError(t("error.unavailable"));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function stop() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
  }

  function reset() {
    stop();
    keep(emptyConversation(viewer));
    setText("");
    setPhoto(null);
    setAgreed(false);
    setError("");
    setNotice(t("cleared"));
  }

  async function pick(kind: PhotoKind, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setAgreed(false);
    try {
      const blob = await shrink(file);
      setPhoto({ kind, blob, url: URL.createObjectURL(blob) });
    } catch {
      setError(t("error.photo"));
    }
  }

  async function allowAi(on: boolean) {
    setError("");
    setAiAllowed(on);
    const saved = await setAiConsent(on).catch(() => false);
    if (!saved) {
      setAiAllowed(!on);
      setError(t("error.aiConsentSave"));
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send(text.trim());
  }

  function removePref(key: keyof Prefs) {
    const prefs = { ...talk.prefs };
    delete prefs[key];
    void send("", "filter", prefs, key === "look" ? null : talk.anchor);
  }

  async function add(cards: StylistCard[]) {
    setError("");
    setNotice("");
    const result =
      cards.length === 1
        ? await addToBag({ slug: cards[0].slug, sku: cards[0].sku, stitching: null, customColour: null, quantity: 1 }).catch(() => null)
        : await addLookToBag(cards.map((c) => c.slug)).catch(() => null);
    if (result?.ok) setNotice(t("added"));
    else setError(t(result?.reason === "limit" ? "error.bagLimit" : "error.add"));
  }

  const active = PREF_KEYS.filter((key) => talk.prefs[key] !== undefined);
  const chip = (key: keyof Prefs) =>
    key === "budget" ? t("pref.budget", { amount: talk.prefs.budget!.toLocaleString("en-IN") }) : key === "look" ? t("pref.look") : String(talk.prefs[key]).replace(/^./, (c) => c.toUpperCase());
  const prompts = talk.messages.length ? ["more", "cheaper", "look"] : ["1", "2", "3"];
  const bothSimple = talk.look && talk.cards.every((c) => c.sku);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[41fr_56fr] lg:gap-[3%]">
      <section aria-labelledby="stylist-talk" className="flex flex-col gap-4 rounded-panel bg-parchment p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="stylist-talk" className="type-section text-peacock">
            {t("talk")}
          </h2>
          <div className="flex flex-col items-end">
            <p className="type-label text-muted">{t("allowance", { left, limit })}</p>
            <p className="type-label text-muted">{t("reset")}</p>
          </div>
        </div>
        <div ref={log} role="log" aria-live="polite" tabIndex={0} className="flex max-h-96 flex-col gap-3 overflow-y-auto">
          <p className="type-body rounded-panel bg-ivory p-3 text-ink">{t("greeting")}</p>
          {talk.messages.map((m, i) => (
            <p key={i} className={`type-body whitespace-pre-line rounded-panel p-3 text-ink ${m.from === "you" ? "ml-8 bg-sage" : "mr-4 bg-ivory"}`}>
              <span className="sr-only">{t(m.from === "you" ? "you" : "stylist")}: </span>
              {m.text}
            </p>
          ))}
          {busy ? <p className="type-label text-muted">{t("thinking")}</p> : null}
        </div>
        {talk.anchor ? (
          <div className="flex items-center gap-3 rounded-panel bg-ivory p-3">
            <Link href={talk.anchor.href} aria-label={talk.anchor.name} className="relative block aspect-[4/5] w-16 shrink-0 overflow-hidden rounded-control bg-sage">
              {talk.anchor.image ? <Image src={talk.anchor.image.url} srcSet={talk.anchor.image.srcSet} alt={talk.anchor.image.alt} fill sizes="64px" className="object-cover" /> : null}
            </Link>
            <div className="flex flex-col gap-1">
              <p className="type-label text-muted">{t("anchor")}</p>
              <p className="type-body font-semibold">
                <Link href={talk.anchor.href} className="text-ink no-underline hover:underline">
                  {talk.anchor.name}
                </Link>
              </p>
              <p className="type-label text-muted">{talk.anchor.meta}</p>
              {talk.anchor.price ? <p className="type-label font-semibold text-ink">{talk.anchor.priceFrom ? t("from", { price: talk.anchor.price }) : talk.anchor.price}</p> : null}
            </div>
          </div>
        ) : null}
        <ul className="flex flex-wrap gap-2">
          {prompts.map((p) => (
            <li key={p}>
              <button type="button" disabled={busy || !available} onClick={() => send(t(`prompt.${p}`))} className="type-label min-h-11 rounded-control border border-peacock px-3 text-peacock hover:bg-sage disabled:opacity-60">
                {t(`prompt.${p}`)}
              </button>
            </li>
          ))}
        </ul>
        <div className="rounded-panel bg-ivory p-3">
          <label className="type-label flex items-start gap-2 text-ink">
            <input type="checkbox" checked={aiAllowed} onChange={(e) => void allowAi(e.target.checked)} className="mt-1 size-5 shrink-0 accent-peacock" />
            <span>{t("aiConsent")}</span>
          </label>
          <p className="type-label mt-2 text-muted">{t("aiConsent.scope")}</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="stylist-message" className="type-label font-medium text-ink">
            {t("message")}
          </label>
          <textarea
            id="stylist-message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) submit(e);
            }}
            rows={3}
            maxLength={600}
            placeholder={t("placeholder")}
            className="type-body rounded-control border border-field-border bg-ivory px-3 py-2 text-ink placeholder:text-muted"
          />
          <div className="flex flex-wrap gap-3">
            {(["inspiration", "wardrobe"] as const).map((kind) => (
              <label key={kind} className="type-label inline-flex min-h-11 cursor-pointer items-center font-medium text-peacock underline underline-offset-4 focus-within:outline-2 focus-within:outline-peacock">
                {t(`photo.${kind}`)}
                <input type="file" accept={TYPES.join(",")} disabled={busy || !available} onChange={(e) => pick(kind, e)} className="sr-only" />
              </label>
            ))}
          </div>
          <p className="type-label text-muted">{t("photo.formats")}</p>
          {photo ? (
            <div className="flex flex-col gap-2 rounded-panel bg-ivory p-3">
              <div className="flex items-start gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview that never leaves the tab */}
                <img src={photo.url} alt={t("photo.alt")} className="h-24 w-20 rounded-control object-cover" />
                <div className="flex flex-col items-start gap-1">
                  <p className="type-label font-medium text-ink">{t(`photo.${photo.kind}.hint`)}</p>
                  <button type="button" onClick={() => setPhoto(null)} className="type-label min-h-11 text-peacock underline">
                    {t("photo.remove")}
                  </button>
                </div>
              </div>
              <label className="type-label flex items-start gap-2 text-ink">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 size-5 shrink-0 accent-peacock" />
                <span>{t("consent")}</span>
              </label>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!available || busy || !aiAllowed || (!text.trim() && !photo)} pending={busy} pendingLabel={t("sending")}>
              {t("send")}
            </Button>
            {busy ? (
              <Button variant="secondary" onClick={stop}>
                {t("stop")}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={reset} disabled={talk.messages.length === 0 && !talk.anchor}>
              {t("new")}
            </Button>
          </div>
        </form>
        {!available ? <p className="type-label font-medium text-error">{t("error.unavailable")}</p> : null}
        <p role="alert" className="type-label font-medium text-error">
          {error}
        </p>
        <p className="type-label text-muted">{t("privacy")}</p>
      </section>

      <section aria-labelledby="stylist-picks" className="flex flex-col gap-4">
        <h2 id="stylist-picks" className="type-section text-peacock">
          {t(talk.look ? "picks.look" : "picks")}
        </h2>
        {active.length ? (
          <ul className="flex flex-wrap gap-2">
            {active.map((key) => (
              <li key={key}>
                <button type="button" disabled={busy} onClick={() => removePref(key)} aria-label={t("pref.remove", { name: chip(key) })} className="type-label min-h-11 rounded-control bg-sage px-3 text-ink">
                  {chip(key)} <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p role="status" className="type-body font-medium text-peacock">
          {notice}
          {notice === t("added") ? (
            <Link href="/cart" className="ml-3 underline underline-offset-4">
              {t("viewBag")}
            </Link>
          ) : null}
        </p>
        {talk.cards.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="type-body measure text-ink">{t("empty")}</p>
            <ButtonLink variant="secondary" href="/products">
              {t("browse")}
            </ButtonLink>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-4 xl:grid-cols-3">
            {talk.cards.map((card) => (
              <li key={card.code} className="flex flex-col gap-2">
                <div className="relative">
                  <Link href={card.href} aria-label={card.name} className="relative block aspect-[4/5] overflow-hidden rounded-panel bg-sage">
                    {card.image ? <Image src={card.image.url} srcSet={card.image.srcSet} alt={card.image.alt} fill sizes="(min-width: 1024px) 18vw, 46vw" className="object-cover" /> : null}
                  </Link>
                  <HeartButton product={{ id: card.id, name: card.name }} returnTo="/stylist" className="absolute right-2 top-2" />
                </div>
                <h3 className="type-body font-semibold">
                  <Link href={card.href} className="text-ink no-underline hover:underline">
                    {card.name}
                  </Link>
                </h3>
                <p className="type-label text-muted">{card.meta}</p>
                <p className="type-body font-semibold text-ink">{card.priceFrom ? t("from", { price: card.price }) : card.price}</p>
                {card.mismatches.length ? <p className="type-label font-medium text-madder">{t("alternative", { what: card.mismatches.map((m) => t(`mismatch.${m}`)).join(", ") })}</p> : null}
                {card.stitchable ? <p className="type-label text-muted">{t("stitchable")}</p> : null}
                <div className="mt-auto flex flex-col gap-2">
                  {card.sku ? (
                    <Button onClick={() => add([card])} className="w-full px-3">
                      {t("add")}
                    </Button>
                  ) : null}
                  {!card.sku || card.stitchable ? (
                    <ButtonLink variant="secondary" href={card.href} className="w-full px-3">
                      {t("options")}
                    </ButtonLink>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        {talk.look && talk.total ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-parchment p-4">
            <p className="type-body font-semibold text-ink">{t("total", { total: talk.total })}</p>
            {bothSimple ? <Button onClick={() => add(talk.cards)}>{t("addLook")}</Button> : <p className="type-label text-muted">{t("lookChoices")}</p>}
          </div>
        ) : null}
      </section>
    </div>
  );
}

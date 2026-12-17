"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ProductCard } from "@/components/ui/ProductCard";
import { makeTranslate } from "@/lib/translate";
import { setAiConsent } from "@/modules/ai/actions";
import { visualCards } from "@/modules/search/actions";
import type { ImageSearchResult } from "@/modules/search/image";
import type { Match } from "@/modules/search/rules";
import type { ListingCard } from "@/modules/storefront/listing";
import { useListing } from "./ListingShell";
import { QuickView, type QuickViewCopy } from "./QuickView";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The largest file that may be chosen. The browser shrinks it well below the server's limit. */
const MAX_FILE_BYTES = 10 * 1024 * 1024;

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

type Reference = { url: string; matches: Match[] };

type State = {
  reference: Reference | null;
  open: () => void;
  remove: () => void;
  viewer: string;
  t: ReturnType<typeof makeTranslate>;
};

const Context = createContext<State | null>(null);

export function useImageSearch(): State {
  const value = useContext(Context);
  if (!value) throw new Error("useImageSearch must be used inside ImageSearchProvider");
  return value;
}

/**
 * Holds the reference picture while the shopper is on the listing, and its
 * dialog. The picture stays in this tab's memory: leaving the listing, signing
 * out or removing it lets it go.
 */
export function ImageSearchProvider({
  copy,
  viewer,
  allowance,
  aiConsent,
  children,
}: {
  copy: Record<string, string>;
  /** Null for a guest. */
  viewer: string | null;
  allowance: { left: number; limit: number } | null;
  /** The saved AI choice. Without it the AI is not called. */
  aiConsent: boolean;
  children: ReactNode;
}) {
  const t = makeTranslate(copy);
  const { params } = useListing();
  const [reference, setReference] = useState<Reference | null>(null);
  const [showing, setShowing] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [aiAllowed, setAiAllowed] = useState(aiConsent);
  const [photo, setPhoto] = useState<{ blob: Blob; key: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [left, setLeft] = useState(allowance?.left ?? 0);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  /** Counts choices, so a slow read of an earlier file cannot replace a later one. */
  const choice = useRef(0);

  useEffect(() => {
    if (showing && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [showing]);
  useEffect(() => () => request.current?.abort(), []);
  // The reference is released when it is replaced, removed or the page is left.
  useEffect(() => {
    const url = reference?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [reference?.url]);

  /** Lets go of a chosen picture that never became the reference. */
  const discard = () => {
    choice.current += 1;
    request.current?.abort();
    setPhoto((held) => {
      if (held) URL.revokeObjectURL(held.url);
      return null;
    });
    setBusy(false);
  };
  const close = () => {
    discard();
    setError("");
    setShowing(false);
  };

  async function choose(file: File | undefined) {
    discard();
    setError("");
    if (!file) return;
    const mine = choice.current;
    try {
      const blob = await shrink(file);
      if (mine === choice.current) setPhoto({ blob, key: crypto.randomUUID(), url: URL.createObjectURL(blob) });
    } catch {
      if (mine === choice.current) setError(t("error.photo"));
    }
  }

  async function find() {
    if (!photo || !agreed || !aiAllowed || !viewer || busy) return;
    const form = new FormData();
    form.set("requestKey", photo.key);
    form.set("viewer", viewer);
    form.set("consent", "yes");
    form.set("photo", photo.blob, "photo.jpg");
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/search/image", { method: "POST", body: form, signal: controller.signal });
      const result = (await response.json()) as ImageSearchResult;
      if (controller.signal.aborted) return;
      setBusy(false);
      if (result.kind === "matches") {
        setLeft(result.left);
        setReference({ url: photo.url, matches: result.matches });
        setPhoto(null);
        setShowing(false);
      } else if (result.kind === "limit") {
        setLeft(0);
      } else {
        if (result.kind === "expired" || result.kind === "signin") setReference(null);
        if (result.kind === "aiConsent") setAiAllowed(false);
        setError(t(`error.${result.kind}`));
      }
    } catch {
      if (controller.signal.aborted) return;
      setBusy(false);
      setError(t("error.unavailable"));
    }
  }

  async function allowAi(on: boolean) {
    setError("");
    setAiAllowed(on);
    if (!on) {
      discard();
      setReference(null);
    }
    const saved = await setAiConsent(on).catch(() => false);
    if (!saved) {
      setAiAllowed(!on);
      setError(t("error.aiConsentSave"));
    }
  }

  /** Both choices are needed before a picture can be chosen or sent. */
  const ready = agreed && aiAllowed;
  const here = params.toString();
  const login = `/login?${new URLSearchParams({ next: here ? `/products?${here}` : "/products" })}`;

  return (
    <Context.Provider value={{ reference, open: () => setShowing(true), remove: () => setReference(null), viewer: viewer ?? "", t }}>
      {children}
      {showing ? (
        <dialog ref={dialog} aria-labelledby="image-search-title" onClose={close} className="m-auto max-h-[90dvh] w-[min(36rem,94vw)] overflow-y-auto rounded-panel bg-ivory p-6 text-ink backdrop:bg-peacock/60">
          <div className="flex items-start justify-between gap-4">
            <h2 id="image-search-title" className="type-section text-peacock">
              {t(viewer ? "image.title" : "image.signin.title")}
            </h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={t("image.close")} className="flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-peacock hover:bg-sage">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {!viewer ? (
            <div className="mt-3 flex flex-col items-start gap-4">
              <p className="type-body">{t("image.signin.body")}</p>
              <Link href={login} className={buttonClasses("primary", "no-underline")}>
                {t("image.signin.action")}
              </Link>
            </div>
          ) : left <= 0 ? (
            <div className="mt-3 flex flex-col items-start gap-4" role="status">
              <p className="type-body">{t("image.limit", { limit: allowance?.limit ?? 0 })}</p>
              <Button onClick={() => dialog.current?.close()}>{t("image.back")}</Button>
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-4">
              <p className="type-label text-muted">{t("image.left", { left, limit: allowance?.limit ?? 0 })}</p>
              <p className="type-label text-muted">{t("image.reset")}</p>
              <p className="type-body">{t("image.body")}</p>
              <p className="type-label text-muted">{t("image.privacy")}</p>
              <label className="type-body flex items-start gap-2">
                <input type="checkbox" checked={aiAllowed} onChange={(e) => void allowAi(e.target.checked)} className="mt-1 size-4 accent-peacock" />
                <span>{t("image.aiConsent")}</span>
              </label>
              <label className="type-body flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => {
                    setAgreed(e.target.checked);
                    // Withdrawing consent drops the picture and the results it gave.
                    if (!e.target.checked) {
                      discard();
                      setReference(null);
                    }
                  }}
                  className="mt-1 size-4 accent-peacock"
                />
                <span>{t("image.consent")}</span>
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (ready) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (ready) void choose(e.dataTransfer.files?.[0]);
                }}
                className={`type-label flex flex-col gap-2 rounded-panel border-2 border-dashed p-4 font-medium ${dragging ? "border-peacock bg-parchment" : "border-field-border bg-sage"} ${ready ? "" : "opacity-70"}`}
              >
                <label htmlFor="image-search-file">{t("image.drop")}</label>
                <input id="image-search-file" type="file" accept={TYPES.join(",")} disabled={!ready} aria-describedby="image-search-file-help" onChange={(e) => void choose(e.target.files?.[0])} className="type-label" />
                <p className="font-normal text-muted">{t("image.file")}</p>
                <p id="image-search-file-help" className="font-normal text-muted">
                  {ready ? "" : t("image.file.locked")}
                </p>
              </div>
              {photo ? (
                // A picture held only in this tab, so there is nothing for an image service to fetch.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.url} alt={t("image.preview")} className="mx-auto max-h-40" />
              ) : null}
              {error ? (
                <p role="alert" className="type-body font-medium text-madder">
                  {error}
                </p>
              ) : null}
              <Button onClick={find} disabled={!photo || !ready} pending={busy} pendingLabel={t("image.finding")}>
                {t("image.find")}
              </Button>
            </div>
          )}
        </dialog>
      ) : null}
    </Context.Provider>
  );
}

export function ImageSearchButton() {
  const { open, t } = useImageSearch();
  return (
    <button type="button" onClick={open} className={buttonClasses("secondary", "px-4")}>
      <Icon name="camera" width={20} height={20} />
      {t("image.open")}
    </button>
  );
}

type VisualCopy = { from: string; quick: QuickViewCopy; rating: string };

/** The results area: the server's own results, or, with a reference picture, the pieces like it. */
export function VisualResults({ copy, children }: { copy: VisualCopy; children: ReactNode }) {
  const { reference, remove, viewer, open, t } = useImageSearch();
  const { params } = useListing();
  const here = params.toString();
  const [shown, setShown] = useState<{ for: string; matches: Match[]; cards: ListingCard[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const matches = reference?.matches;

  useEffect(() => {
    if (!matches) return;
    // A later change of filters makes this answer stale.
    let stale = false;
    const done = (cards: ListingCard[] | null) => {
      if (!stale) setShown({ for: here, matches, cards });
    };
    visualCards({ viewer, codes: matches.map((m) => m.code), params: here }).then(
      (result) => {
        if (stale) return;
        if (result.kind === "cards") done(result.cards);
        else remove();
      },
      () => done(null),
    );
    return () => {
      stale = true;
    };
    // `remove` is a new function on every render and does the same thing each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, here, viewer, attempt]);

  if (!reference) return <>{children}</>;
  const ready = shown && shown.for === here && shown.matches === reference.matches ? shown : null;
  const alike = new Map(reference.matches.map((m) => [m.code, m.alike.map((a) => t(`image.trait.${a}`)).join(", ")]));

  return (
    <section aria-labelledby="visual-heading" aria-busy={!ready}>
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-panel bg-sage p-4">
        {/* Held only in this tab. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={reference.url} alt={t("image.reference")} className="h-14" />
        <div role="status" className="mr-auto">
          <h2 id="visual-heading" className="type-body font-semibold text-peacock">
            {!ready ? t("image.loading") : ready.cards === null ? t("error.unavailable") : ready.cards.length === 0 ? t("image.none") : t("image.results", { n: ready.cards.length })}
          </h2>
        </div>
        {ready && ready.cards === null ? (
          <Button
            variant="secondary"
            onClick={() => {
              setShown(null);
              setAttempt((n) => n + 1);
            }}
          >
            {t("image.retry")}
          </Button>
        ) : null}
        <Button variant="secondary" onClick={open}>
          {t("image.replace")}
        </Button>
        <Button variant="secondary" onClick={remove}>
          {t("image.remove")}
        </Button>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3 lg:gap-x-6">
        {ready?.cards?.map((card) => (
          <li key={card.id}>
            <ProductCard product={card} fromLabel={copy.from} ratingLabel={copy.rating} action={<QuickView card={card} copy={copy.quick} />} />
            <p className="type-label mt-1 text-madder">{t("image.alike", { traits: alike.get(card.code) ?? "" })}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

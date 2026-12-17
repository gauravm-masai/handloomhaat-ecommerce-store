"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Translate } from "@/lib/translate";
import { setAiConsent } from "@/modules/ai/actions";
import type { ColourWordsResult } from "@/modules/studio/colour-words";

export type Allowance = { left: number; limit: number };

/** The day's AI messages left, shown before anything is asked. */
export function AllowanceLine({ allowance, t }: { allowance: Allowance; t: Translate }) {
  return (
    <p className="type-label text-muted">
      {t("ai.left", allowance)} {t("ai.reset")}
    </p>
  );
}

/**
 * Describe a colour in words, such as "deep emerald green". The AI turns the words into
 * one colour, which is chosen like any other; the words are not saved. It takes one of the
 * day's AI messages. This is also where the shopper gives or withdraws the saved AI choice
 * used by every AI feature in the studio.
 */
export function ColourWords({
  allowed,
  onAllowed,
  allowance,
  onAllowance,
  available,
  t,
  onShade,
}: {
  allowed: boolean;
  onAllowed: (on: boolean) => void;
  allowance: Allowance;
  onAllowance: (allowance: Allowance) => void;
  available: boolean;
  t: Translate;
  onShade: (shade: string) => void;
}) {
  const [words, setWords] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [found, setFound] = useState<{ words: string; shade: string } | null>(null);
  /** One key per phrase, so pressing the button again after a failure is not counted twice. */
  const [key, setKey] = useState(() => crypto.randomUUID());

  async function allow(on: boolean) {
    setMessage("");
    onAllowed(on);
    const saved = await setAiConsent(on).catch(() => false);
    if (!saved) {
      onAllowed(!on);
      setMessage(t("ai.error.aiConsentSave"));
    }
  }

  async function find() {
    const phrase = words.trim();
    if (!allowed) return setMessage(t("ai.error.aiConsent"));
    if (phrase.length < 2) return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/colour-words", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words: phrase, requestKey: key }),
      });
      const result = (await response.json()) as ColourWordsResult;
      if (result.kind === "colour") {
        onAllowance({ left: result.left, limit: result.limit });
        setFound({ words: phrase, shade: result.shade });
        setKey(crypto.randomUUID());
        onShade(result.shade);
      } else if (result.kind === "none") {
        onAllowance({ left: result.left, limit: result.limit });
        setMessage(t("words.none"));
      } else if (result.kind === "limit") {
        onAllowance({ left: 0, limit: result.limit });
        setMessage(t("ai.error.limit", { limit: result.limit }));
      } else {
        if (result.kind === "aiConsent") onAllowed(false);
        setMessage(t(`ai.error.${result.kind}`));
      }
    } catch {
      setMessage(t("ai.error.unavailable"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-sage pt-4">
      <h3 className="type-body flex flex-wrap items-center gap-2 font-semibold">
        {t("words.heading")}
        <span className="type-label rounded-control bg-peacock px-2 py-0.5 text-ivory">{t("ai.badge")}</span>
      </h3>
      <p className="type-label text-muted">{t("words.help")}</p>
      <label className="type-label flex items-start gap-2 text-ink">
        <input type="checkbox" checked={allowed} onChange={(e) => void allow(e.target.checked)} className="mt-1 size-5 shrink-0 accent-peacock" />
        <span>{t("ai.consent")}</span>
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <label className="type-label flex min-w-0 flex-1 flex-col gap-1 font-medium">
          {t("words.label")}
          <input
            type="text"
            value={words}
            maxLength={60}
            onChange={(e) => setWords(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void find();
              }
            }}
            placeholder={t("words.placeholder")}
            className="type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 text-ink placeholder:text-muted"
          />
        </label>
        <Button variant="secondary" onClick={() => void find()} pending={pending} pendingLabel={t("words.pending")} disabled={!available || words.trim().length < 2 || allowance.left <= 0}>
          {t("words.button")}
        </Button>
      </div>
      <AllowanceLine allowance={allowance} t={t} />
      <p role="status" className="type-label font-medium text-peacock empty:hidden">
        {found ? t("words.found", { words: found.words, shade: found.shade.toUpperCase() }) : ""}
      </p>
      <p role="alert" className="type-label font-medium text-error empty:hidden">
        {!available ? t("ai.error.unavailable") : message}
      </p>
    </div>
  );
}

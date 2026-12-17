"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Translate } from "@/lib/translate";
import { setAiConsent } from "@/modules/ai/actions";
import type { ColourPreviewResult } from "@/modules/studio/colour-preview";

export type AiPicture = { shade: string; sku: string; image: string };

/**
 * An optional AI picture of the chosen colour. It is asked for on purpose (it uses
 * one of the day's 20 AI messages) and the picture is only held in this tab: it is
 * never saved, and changing the colour or the size drops it. If the AI fails, the
 * colour can still be ordered.
 */
export function AiColour({
  slug,
  sku,
  shade,
  aiConsent,
  available,
  limit,
  t,
  onPicture,
}: {
  slug: string;
  sku: string;
  shade: string;
  aiConsent: boolean;
  available: boolean;
  limit: number;
  t: Translate;
  onPicture: (picture: AiPicture | null) => void;
}) {
  const [allowed, setAllowed] = useState(aiConsent);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [left, setLeft] = useState<{ left: number; limit: number } | null>(null);

  async function allow(on: boolean) {
    setMessage("");
    setAllowed(on);
    const saved = await setAiConsent(on).catch(() => false);
    if (!saved) {
      setAllowed(!on);
      setMessage(t("ai.error.aiConsentSave"));
    }
  }

  async function ask() {
    if (!allowed) return setMessage(t("ai.error.aiConsent"));
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/colour-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, sku, shade, requestKey: crypto.randomUUID() }),
      });
      const result = (await response.json()) as ColourPreviewResult;
      if (result.kind === "preview") {
        onPicture({ shade, sku, image: result.image });
        setLeft({ left: result.left, limit: result.limit });
      } else if (result.kind === "exists") setMessage(t("ai.exists", { colour: result.colour }));
      else if (result.kind === "limit") setMessage(t("ai.error.limit", { limit: result.limit }));
      else {
        if (result.kind === "aiConsent") setAllowed(false);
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
      <label className="type-label flex items-start gap-2 text-ink">
        <input type="checkbox" checked={allowed} onChange={(e) => void allow(e.target.checked)} className="mt-1 size-5 shrink-0 accent-peacock" />
        <span>{t("ai.consent")}</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => void ask()} pending={pending} pendingLabel={t("ai.pending")} disabled={!available || !shade}>
          {t("ai.button")}
        </Button>
        {left ? <span className="type-label text-muted">{t("ai.left", left)}</span> : null}
      </div>
      <p className="type-label text-muted">{t("ai.note", { limit })}</p>
      <p role="alert" className="type-label font-medium text-error empty:hidden">
        {!available ? t("ai.error.unavailable") : message}
      </p>
    </div>
  );
}

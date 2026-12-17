"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Translate } from "@/lib/translate";
import type { ColourPreviewResult } from "@/modules/studio/colour-preview";
import { AllowanceLine, type Allowance } from "./ColourWords";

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
  allowed,
  available,
  allowance,
  onAllowance,
  t,
  onPicture,
}: {
  slug: string;
  sku: string;
  shade: string;
  /** The saved AI choice, given or withdrawn in the box above. */
  allowed: boolean;
  available: boolean;
  allowance: Allowance;
  onAllowance: (allowance: Allowance) => void;
  t: Translate;
  onPicture: (picture: AiPicture | null) => void;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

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
        onAllowance({ left: result.left, limit: result.limit });
      } else if (result.kind === "exists") setMessage(t("ai.exists", { colour: result.colour }));
      else if (result.kind === "limit") {
        onAllowance({ left: 0, limit: result.limit });
        setMessage(t("ai.error.limit", { limit: result.limit }));
      }
      else {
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
        {t("ai.heading")}
        <span className="type-label rounded-control bg-peacock px-2 py-0.5 text-ivory">{t("ai.badge")}</span>
      </h3>
      <p className="type-label text-muted">{t("ai.help")}</p>
      <AllowanceLine allowance={allowance} t={t} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => void ask()} pending={pending} pendingLabel={t("ai.pending")} disabled={!available || !shade || !allowed || allowance.left <= 0}>
          {t("ai.button")}
        </Button>
      </div>
      {!allowed ? <p className="type-label text-muted">{t("ai.needsConsent")}</p> : null}
      <p className="type-label text-muted">{t("ai.note", { limit: allowance.limit })}</p>
      <p role="alert" className="type-label font-medium text-error empty:hidden">
        {!available ? t("ai.error.unavailable") : message}
      </p>
    </div>
  );
}

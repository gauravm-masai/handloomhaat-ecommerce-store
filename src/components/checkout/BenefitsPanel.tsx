"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import { formatCount } from "@/lib/number";
import type { Translate } from "@/lib/translate";
import type { BenefitSelection, BenefitView } from "@/modules/checkout/contracts";

/**
 * Offer code, points and the gift coupon. It only asks: every amount shown comes
 * back from the server, which prices the bag again for each change. Nothing is
 * spent here; the order is what spends them.
 */
export function BenefitsPanel({
  t,
  view,
  selection,
  busy,
  rejection,
  onChange,
  onEdit,
  joinHref,
}: {
  t: Translate;
  view: BenefitView;
  selection: BenefitSelection;
  busy: boolean;
  /** A message for the code, points or coupon the server just refused. */
  rejection: { code?: string; points?: string; gift?: string };
  /** Asks the server about a new selection. Resolves to what it said about the code. */
  onChange: (next: BenefitSelection) => Promise<void>;
  /** The shopper is typing in the code or points box: any earlier refusal for it no longer applies. */
  onEdit: (field: "code" | "points") => void;
  joinHref: string;
}) {
  const [draftCode, setDraftCode] = useState(selection.code);
  const [draftPoints, setDraftPoints] = useState(selection.points ? String(selection.points) : "");
  const [pointsError, setPointsError] = useState("");

  const applied = view.code.state === "APPLIED" || view.code.state === "EXCLUDED";
  const codeMessage = rejection.code ? t(`benefit.reject.${rejection.code}`) : "";
  const winner = view.winner;

  // The panel sits inside the checkout form, so it cannot hold forms of its own.
  // Enter in a box applies that box, and never places the order.
  const onEnter = (act: () => void) => (event: React.KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    act();
  };

  async function applyCode() {
    if (busy || !draftCode.trim()) return;
    await onChange({ ...selection, code: draftCode.trim() });
  }

  async function applyPoints() {
    if (busy) return;
    const n = Number(draftPoints);
    if (!draftPoints.trim() || !Number.isInteger(n) || n < 0 || n > view.pointsLimit) {
      setPointsError(t("benefit.points.err", { max: formatCount(view.pointsLimit) }));
      return;
    }
    setPointsError("");
    await onChange({ ...selection, points: n });
  }

  const box = "flex flex-col gap-2 rounded-control border border-field-border p-3";
  const input = "type-body min-h-11 w-full min-w-0 rounded-control border border-field-border bg-ivory px-3 text-ink";

  return (
    <fieldset className="min-w-0 rounded-panel border border-sage p-5">
      <legend className="type-section text-peacock">{t("benefit.heading")}</legend>
      <div className="mt-4 flex flex-col gap-5">
        <div className={box}>
          <div className="flex flex-col gap-2">
            <label htmlFor="offer-code" className="type-body font-semibold">
              {t("benefit.code.label")}
            </label>
            <div className="flex gap-2">
              <input
                id="offer-code"
                value={draftCode}
                onChange={(e) => {
                  setDraftCode(e.target.value);
                  onEdit("code");
                }}
                onKeyDown={onEnter(() => void applyCode())}
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={40}
                aria-invalid={codeMessage ? true : undefined}
                aria-describedby="offer-code-status"
                className={input}
              />
              <Button variant="secondary" pending={busy} pendingLabel={t("benefit.working")} onClick={() => void applyCode()}>
                {t("benefit.code.apply")}
              </Button>
            </div>
          </div>
          <div id="offer-code-status" role="status" aria-live="polite" className="type-label">
            {codeMessage ? <p className="font-medium text-error">{codeMessage}</p> : null}
            {view.code.state === "APPLIED" && winner ? <p className="text-peacock">{t("benefit.code.applied", { name: winner.name, amount: formatInr(winner.savingPaise) })}</p> : null}
            {view.code.state === "EXCLUDED" ? <p className="text-muted">{t("benefit.code.excluded", { name: view.excluded?.name ?? "" })}</p> : null}
            {view.code.state !== "APPLIED" && winner && !winner.code ? <p className="text-peacock">{t("benefit.auto", { name: winner.name, amount: formatInr(winner.savingPaise) })}</p> : null}
            {view.code.state === "APPLIED" && view.excluded ? <p className="text-muted">{t("benefit.excluded", { name: view.excluded.name, amount: formatInr(view.excluded.savingPaise) })}</p> : null}
          </div>
          {applied ? (
            <button
              type="button"
              onClick={() => {
                setDraftCode("");
                onEdit("code");
                void onChange({ ...selection, code: "" });
              }}
              className="type-body min-h-11 self-start text-peacock underline underline-offset-4"
            >
              {t("benefit.code.remove")}
            </button>
          ) : null}
        </div>

        {view.member ? (
          <>
            <div className={box}>
              <h3 className="type-body font-semibold">{t("benefit.points.heading")}</h3>
              {view.pointsAvailable === 0 ? (
                <p className="type-label text-muted">{t("benefit.points.nobalance")}</p>
              ) : view.pointsLimit === 0 ? (
                <p className="type-label text-muted">{t("benefit.points.none")}</p>
              ) : (
                <>
                  <p className="type-label text-muted">
                    {t("benefit.points.available", { points: formatCount(view.pointsAvailable), amount: formatInr(view.pointsAvailable * 100) })} {t("benefit.points.limit", { max: formatCount(view.pointsLimit) })}
                  </p>
                  <div className="flex gap-2">
                    <label htmlFor="points-use" className="sr-only">
                      {t("benefit.points.label")}
                    </label>
                    <input
                      id="points-use"
                      inputMode="numeric"
                      value={draftPoints}
                      onChange={(e) => {
                        setDraftPoints(e.target.value);
                        setPointsError("");
                        onEdit("points");
                      }}
                      onKeyDown={onEnter(() => void applyPoints())}
                      aria-invalid={pointsError || rejection.points ? true : undefined}
                      aria-describedby="points-status"
                      className={input}
                    />
                    <Button variant="secondary" pending={busy} pendingLabel={t("benefit.working")} onClick={() => void applyPoints()}>
                      {t("benefit.points.use")}
                    </Button>
                  </div>
                </>
              )}
              <div id="points-status" role="status" aria-live="polite" className="type-label">
                {pointsError || rejection.points ? <p className="font-medium text-error">{pointsError || t("benefit.points.err", { max: formatCount(view.pointsLimit) })}</p> : null}
                {view.pointsUsed > 0 ? <p className="text-peacock">{t("benefit.points.applied", { points: view.pointsUsed, amount: formatInr(view.pointsPaise) })}</p> : null}
              </div>
              {selection.points > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftPoints("");
                    void onChange({ ...selection, points: 0 });
                  }}
                  className="type-body min-h-11 self-start text-peacock underline underline-offset-4"
                >
                  {t("benefit.points.remove")}
                </button>
              ) : null}
            </div>

            {view.giftBalancePaise > 0 ? (
              <div className={box}>
                <h3 className="type-body font-semibold">{t("benefit.gift.heading")}</h3>
                <p className="type-label text-muted">{t("benefit.gift.available", { amount: formatInr(view.giftBalancePaise) })}</p>
                {view.giftLimitPaise === 0 && !selection.gift ? <p className="type-label text-muted">{t("benefit.gift.none")}</p> : null}
                <div role="status" aria-live="polite" className="type-label">
                  {rejection.gift ? <p className="font-medium text-error">{t("benefit.gift.none")}</p> : null}
                  {view.couponPaise > 0 ? <p className="text-peacock">{t("benefit.gift.applied", { amount: formatInr(view.couponPaise) })}</p> : null}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="self-start"
                  disabled={view.giftLimitPaise === 0 && !selection.gift}
                  pending={busy}
                  pendingLabel={t("benefit.working")}
                  onClick={() => void onChange({ ...selection, gift: !selection.gift })}
                >
                  {selection.gift ? t("benefit.gift.remove") : t("benefit.gift.use")}
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="type-label text-muted">
            {t("benefit.join")}{" "}
            <Link href={joinHref} className="font-medium text-peacock underline underline-offset-4">
              {t("benefit.join.link")}
            </Link>
          </p>
        )}
      </div>
    </fieldset>
  );
}

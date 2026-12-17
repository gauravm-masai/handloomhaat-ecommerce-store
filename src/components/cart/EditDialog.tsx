"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { formatInr } from "@/lib/money";
import type { Translate } from "@/lib/translate";
import { editBagLineAction } from "@/modules/cart/actions";
import { STITCH_KEYS, type StitchChoice } from "@/modules/cart/config";
import type { CartLineView } from "@/modules/cart/service";
import { promisedDate, quote, type PricingPolicy } from "@/modules/pricing/quote";

const FIELD_LABEL = { designs: "edit.design", necklines: "edit.neckline", sleeves: "edit.sleeves", linings: "edit.lining" } as const;
const selectClass = "type-body min-h-11 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink";

/**
 * The bag's Edit dialog. It changes one line's blouse choices and custom colour, shows
 * the new line total and delivery date as the choices change, and saves only on
 * "Save changes": Cancel leaves the line as it was. The preview uses the shared pricing
 * rules; the server prices and checks the saved line again. If the bag changed underneath
 * (another tab), the dialog stays open with what was typed and says so; nothing is lost silently.
 */
export function EditDialog({
  line,
  policy,
  version,
  t,
  onClose,
  onSaved,
  onStale,
}: {
  line: CartLineView;
  policy: PricingPolicy;
  version: number;
  t: Translate;
  onClose: () => void;
  onSaved: () => void;
  onStale: () => void;
}) {
  const edit = line.edit;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [pending, start] = useTransition();
  const offered = edit?.stitchingOffered ?? null;
  const [stitchOn, setStitchOn] = useState(Boolean(edit?.stitching));
  const [stitch, setStitch] = useState<StitchChoice>(edit?.stitching ?? {});
  const [colourOn, setColourOn] = useState(Boolean(edit?.customColour));
  const [colour, setColour] = useState(edit?.customColour ?? edit?.colours?.[0] ?? "");
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  if (!edit) return null;

  const palette = edit.colours ?? [];
  const colours = edit.customColour && !palette.includes(edit.customColour) ? [edit.customColour, ...palette] : palette;
  const needsMeasurements = stitchOn && !edit.hasMeasurements;
  const chosenStitch: StitchChoice | null = stitchOn ? stitch : null;
  const chosenColour = colourOn && colour ? colour : null;

  const preview = quote(line.basePaise, { stitching: stitchOn, customColour: chosenColour !== null }, policy);
  const total = preview.totalPaise * line.quantity;
  const date = promisedDate(new Date(), preview.days).label;
  const changed = JSON.stringify(chosenStitch ?? null) !== JSON.stringify(edit.stitching ?? null) || chosenColour !== edit.customColour;

  function toggleStitch(on: boolean) {
    setStitchOn(on);
    setStitch(on && offered ? Object.fromEntries(STITCH_KEYS.flatMap((k) => (offered[k].length > 0 ? [[k, edit?.stitching?.[k] ?? offered[k][0]]] : [])) ) : {});
    setError("");
  }

  function save() {
    if (!edit || needsMeasurements) return;
    setError("");
    setStale(false);
    start(async () => {
      try {
        const result = await editBagLineAction({ lineId: line.id, stitching: chosenStitch, customColour: chosenColour, expectedVersion: version });
        if (result.ok) onSaved();
        else if (result.reason === "stale") {
          setStale(true);
          onStale();
        } else if (result.reason === "measurements") setError(t("edit.error.measure"));
        else setError(t("edit.error"));
      } catch {
        setError(t("edit.error"));
      }
    });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[90dvh] w-[min(34rem,94vw)] overflow-y-auto rounded-panel bg-ivory p-0 text-ink backdrop:bg-peacock/60"
    >
      <div className="relative flex flex-col gap-4 p-5 sm:p-6">
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t("edit.close")} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-ivory text-2xl text-peacock hover:bg-sage">
          <span aria-hidden="true">×</span>
        </button>
        <h2 id={titleId} className="type-section pr-10 text-peacock">
          {t("edit.title", { name: line.name })}
        </h2>

        {offered ? (
          <fieldset className="flex flex-col gap-3">
            <label className="type-body flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" checked={stitchOn} onChange={(e) => toggleStitch(e.target.checked)} className="size-5 accent-peacock" />
              {t("edit.stitch")}
            </label>
            {stitchOn
              ? STITCH_KEYS.filter((k) => offered[k].length > 0).map((k) => (
                  <label key={k} className="type-label flex flex-col gap-1 font-medium">
                    {t(FIELD_LABEL[k])}
                    <select value={stitch[k] ?? offered[k][0]} onChange={(e) => setStitch({ ...stitch, [k]: e.target.value })} className={selectClass}>
                      {offered[k].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                ))
              : null}
            {needsMeasurements ? (
              <p className="type-label font-medium text-madder">
                {t("edit.needMeasure")}{" "}
                <Link href={edit.studioHref} className="underline underline-offset-4">
                  {t("edit.studio")}
                </Link>
              </p>
            ) : null}
          </fieldset>
        ) : null}

        {edit.colours !== null && colours.length > 0 ? (
          <fieldset className="flex flex-col gap-3">
            <label className="type-body flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" checked={colourOn} onChange={(e) => setColourOn(e.target.checked)} className="size-5 accent-peacock" />
              {t("edit.colour")}
            </label>
            {colourOn ? (
              <label className="type-label flex flex-col gap-1 font-medium">
                {t("edit.colour.pick")}
                <select value={colour} onChange={(e) => setColour(e.target.value)} className={selectClass}>
                  {colours.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            ) : null}
          </fieldset>
        ) : null}

        <p className="type-body font-semibold tabular-nums" aria-live="polite">
          {t("edit.preview", { total: formatInr(total), date })}
        </p>
        <p role="alert" className="type-body font-medium text-error empty:hidden">
          {stale ? t("edit.stale") : error}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={save} pending={pending} disabled={!changed || needsMeasurements}>
            {t("edit.save")}
          </Button>
          <Button variant="secondary" onClick={() => dialog.current?.close()}>
            {t("edit.cancel")}
          </Button>
        </div>
        <Link href={edit.studioHref} className="type-label font-medium text-peacock underline underline-offset-4">
          {t("edit.studio")}
        </Link>
      </div>
    </dialog>
  );
}

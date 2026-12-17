"use client";

import type { Translate } from "@/lib/translate";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
import { isShade } from "@/modules/cart/shade";
import type { ProfileView } from "@/modules/cart/studio";
import { chip, linkButton } from "./styles";
import { STITCH_FIELDS, type Draft } from "./types";

/** Step three. Every choice in one place, with a way back to change each. Nothing is saved until the shopper confirms. */
export function ReviewStep({
  draft,
  colour,
  sizes,
  profiles,
  hasColour,
  hasStitching,
  t,
  tm,
  onSize,
  onEdit,
}: {
  draft: Draft;
  colour: string;
  /** The sizes of this colour, empty when the product has none. */
  sizes: { sku: string; size: string }[];
  profiles: ProfileView[];
  hasColour: boolean;
  hasStitching: boolean;
  t: Translate;
  tm: Translate;
  onSize: (sku: string) => void;
  onEdit: (step: "colour" | "stitching") => void;
}) {
  const profile = profiles.find((p) => p.id === draft.profileId) ?? null;
  const sleeveless = draft.stitch.sleeves?.trim().toLowerCase() === "sleeveless";
  const measured = profile ? profile.measurements : null;

  return (
    <section aria-labelledby="studio-review" className="flex flex-col gap-4">
      <h2 id="studio-review" className="type-section text-peacock">
        {t("review.heading")}
      </h2>

      {sizes.length > 0 ? (
        <div role="group" aria-labelledby="studio-size" className="flex flex-col gap-2">
          <p id="studio-size" className="type-body font-semibold">
            {t("review.size")}
          </p>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <button key={s.sku} type="button" aria-pressed={s.sku === draft.sku} onClick={() => onSize(s.sku)} className={chip(s.sku === draft.sku)}>
                {s.size}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <dl className="type-body flex flex-col divide-y divide-sage border-y border-sage">
        <div className="flex flex-wrap justify-between gap-2 py-3">
          <dt className="font-semibold">{t("review.colour")}</dt>
          <dd className="flex items-center gap-2">
            {isShade(draft.shade) ? <span aria-hidden="true" className="size-5 rounded-control border border-taupe" style={{ backgroundColor: draft.shade }} /> : null}
            {draft.shade ? t("review.custom", { shade: draft.shade.toUpperCase() }) : t("review.original", { colour })}
            {hasColour ? (
              <button type="button" onClick={() => onEdit("colour")} className={linkButton}>
                {t("review.edit")}
              </button>
            ) : null}
          </dd>
        </div>
        {hasStitching ? (
          <div className="flex flex-wrap justify-between gap-2 py-3">
            <dt className="font-semibold">{t("review.stitching")}</dt>
            <dd className="flex flex-col items-end gap-1 text-right">
              {draft.stitchOn ? (
                <>
                  <span>{STITCH_FIELDS.map(([k]) => draft.stitch[k]).filter(Boolean).join(" · ")}</span>
                  <details>
                    <summary className="cursor-pointer text-peacock underline underline-offset-4">{t("review.measurements", { source: profile ? profile.label : t("measure.manual") })}</summary>
                    <ul className="mt-2 text-left">
                      {MEASUREMENT_FIELDS.filter((f) => !(sleeveless && "sleeve" in f)).map((f) => (
                        <li key={f.key} className="flex justify-between gap-6">
                          <span>{tm(`m.${f.key}`)}</span>
                          <span className="tabular-nums">{t("measure.inches", { value: measured ? (measured[f.key] ?? 0) / 4 : draft.values[f.key] ?? "" })}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                  {draft.note.trim() ? <span className="text-muted">{t("review.note", { note: draft.note.trim() })}</span> : null}
                </>
              ) : (
                <span>{t("review.none")}</span>
              )}
              <button type="button" onClick={() => onEdit("stitching")} className={linkButton}>
                {t("review.edit")}
              </button>
            </dd>
          </div>
        ) : null}
      </dl>

      {draft.stitchOn || draft.shade ? <p className="type-body rounded-panel bg-sage p-4">{t("review.madeToOrder")}</p> : null}
    </section>
  );
}

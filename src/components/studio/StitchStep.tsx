"use client";

import { Field } from "@/components/ui/Field";
import type { Translate } from "@/lib/translate";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
import type { StitchingOptions } from "@/modules/storefront/product";
import type { ProfileView } from "@/modules/cart/studio";
import { selectClass } from "./styles";
import { STITCH_FIELDS, type Draft } from "./types";

const MANUAL = "";

/**
 * Step two. Only the blouse choices the maker offers appear. Measurements come from
 * a saved profile or are typed in inches, in quarter steps. Switching stitching off
 * clears the measurements and the note from what is sent.
 */
export function StitchStep({
  offered,
  draft,
  profiles,
  errors,
  fee,
  days,
  t,
  tm,
  onChange,
}: {
  offered: StitchingOptions;
  draft: Draft;
  profiles: ProfileView[];
  /** Field key to error code, from the shared checker or the server. */
  errors: Record<string, string>;
  fee: string;
  days: number;
  t: Translate;
  /** Measurement labels, hints and error texts. */
  tm: Translate;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const sleeveless = draft.stitch.sleeves?.trim().toLowerCase() === "sleeveless";
  const profile = profiles.find((p) => p.id === draft.profileId) ?? null;

  return (
    <section aria-labelledby="studio-stitch" className="flex flex-col gap-5">
      <h2 id="studio-stitch" className="type-section text-peacock">
        {t("stitch.heading")}
      </h2>

      <label className="type-body flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input
          type="checkbox"
          checked={draft.stitchOn}
          onChange={(e) =>
            onChange({
              stitchOn: e.target.checked,
              stitch: e.target.checked ? Object.fromEntries(STITCH_FIELDS.map(([key]) => [key, offered[key][0] ?? ""])) : {},
            })
          }
          className="size-5 accent-peacock"
        />
        <span>{t("stitch.label")}</span>
        <span className="ml-auto">{t("stitch.fee", { fee, days })}</span>
      </label>

      {!draft.stitchOn ? (
        <p className="type-body rounded-panel bg-sage p-4">{t("stitch.off")}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {STITCH_FIELDS.map(([key, label]) =>
              offered[key].length > 0 ? (
                <label key={key} className="type-label flex flex-col gap-1 font-medium">
                  {t(label)}
                  <select value={draft.stitch[key] ?? ""} onChange={(e) => onChange({ stitch: { ...draft.stitch, [key]: e.target.value } })} className={selectClass}>
                    {offered[key].map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null,
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-sage pt-4">
            <h3 className="type-body font-semibold">{t("measure.heading")}</h3>
            <p className="type-label text-muted">{t("measure.intro")}</p>
            <label className="type-label flex flex-col gap-1 font-medium">
              {t("measure.source")}
              <select
                value={draft.profileId ?? MANUAL}
                onChange={(e) => onChange({ profileId: e.target.value === MANUAL ? null : e.target.value })}
                className={selectClass}
              >
                <option value={MANUAL}>{t("measure.manual")}</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {MEASUREMENT_FIELDS.filter((f) => !(sleeveless && "sleeve" in f)).map((f) =>
                profile ? (
                  <p key={f.key} className="type-body flex justify-between gap-3 border-b border-sage py-2">
                    <span>{tm(`m.${f.key}`)}</span>
                    <span className="tabular-nums">{t("measure.inches", { value: (profile.measurements[f.key] ?? 0) / 4 })}</span>
                  </p>
                ) : (
                  <Field
                    key={f.key}
                    id={`studio-m-${f.key}`}
                    label={tm(`m.${f.key}`)}
                    help={tm(`m.${f.key}.hint`)}
                    inputMode="decimal"
                    maxLength={6}
                    value={draft.values[f.key] ?? ""}
                    onChange={(e) => onChange({ values: { ...draft.values, [f.key]: e.target.value } })}
                    error={errors[f.key] ? tm(`err.${errors[f.key]}`, { min: f.min, max: f.max }) : undefined}
                  />
                ),
              )}
            </div>

            {!profile ? (
              <Field
                id="studio-save-as"
                label={t("measure.saveAs")}
                help={t("measure.saveAs.help")}
                maxLength={60}
                value={draft.saveAs}
                onChange={(e) => onChange({ saveAs: e.target.value })}
              />
            ) : null}
          </div>

          <label className="type-label flex flex-col gap-1 border-t border-sage pt-4 font-medium">
            {t("note.label")}
            <textarea rows={3} maxLength={400} value={draft.note} onChange={(e) => onChange({ note: e.target.value })} className={selectClass} />
            <span className="font-normal text-muted">{t("note.help")}</span>
          </label>
        </>
      )}
    </section>
  );
}

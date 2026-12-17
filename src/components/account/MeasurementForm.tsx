"use client";

import { useActionState, useMemo, useState } from "react";
import { FormMessage, Submit, fieldError } from "@/components/auth/formParts";
import { ButtonLink } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { makeTranslate } from "@/lib/translate";
import { saveProfileAction } from "@/modules/account/actions";
import { cmToQuarterInches, inchesToCm, type LengthUnit } from "@/modules/account/rules";
import { idle } from "@/modules/auth/formState";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";

type Initial = { id: string; version: number; name: string; inches: Record<string, string> };

const UNITS: LengthUnit[] = ["in", "cm"];

/**
 * One measurement profile: a name and the ten blouse measurements. They can be typed in
 * inches or centimetres; the server always receives inches in quarter steps (a hidden
 * field per measurement), so what is saved never depends on the unit that was shown.
 */
export function MeasurementForm({ copy, initial, unit: startUnit }: { copy: Record<string, string>; initial: Initial | null; unit: LengthUnit }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(saveProfileAction, idle);
  const [unit, setUnit] = useState<LengthUnit>(startUnit);
  // What is typed, in the unit on screen.
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      MEASUREMENT_FIELDS.map((f) => {
        const inches = initial?.inches[f.key] ?? "";
        const n = Number.parseFloat(inches);
        return [f.key, startUnit === "cm" && Number.isFinite(n) ? String(inchesToCm(n)) : inches];
      }),
    ),
  );

  const toInches = (text: string): string => {
    if (unit === "in") return text;
    const n = Number.parseFloat(text);
    return Number.isFinite(n) && /^\d{1,3}(\.\d{1,2})?$/.test(text.trim()) ? String(cmToQuarterInches(n)) : text;
  };

  function switchTo(next: LengthUnit) {
    if (next === unit) return;
    setTyped((now) =>
      Object.fromEntries(
        Object.entries(now).map(([k, v]) => {
          const n = Number.parseFloat(v);
          if (!Number.isFinite(n)) return [k, v];
          return [k, next === "cm" ? String(inchesToCm(n)) : String(cmToQuarterInches(n))];
        }),
      ),
    );
    setUnit(next);
  }

  return (
    <form action={action} noValidate className="flex max-w-2xl flex-col gap-5">
      <FormMessage state={state} t={t} />
      {initial ? (
        <>
          <input type="hidden" name="id" value={initial.id} />
          <input type="hidden" name="version" value={initial.version} />
        </>
      ) : null}
      <Field name="name" label={t("measurements.name")} help={t("measurements.name.help")} maxLength={60} required defaultValue={state.values?.name ?? initial?.name ?? ""} error={fieldError(state, t, "name")} />

      <div role="group" aria-label={t("measurements.unit.label")} className="flex flex-wrap items-center gap-3">
        <span className="type-label font-medium text-ink">{t("measurements.unit.label")}</span>
        <div className="inline-flex overflow-hidden rounded-control border border-peacock">
          {UNITS.map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={unit === u}
              onClick={() => switchTo(u)}
              className={`type-body min-h-11 px-5 ${unit === u ? "bg-peacock text-ivory" : "text-peacock hover:bg-sage"}`}
            >
              {t(`measurements.unit.name.${u}`)}
            </button>
          ))}
        </div>
        {unit === "cm" ? <p className="type-label text-muted">{t("measurements.unit.cm.note")}</p> : null}
      </div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        {MEASUREMENT_FIELDS.map((f, i) => {
          const range = unit === "cm" ? t("measurements.range.cm", { min: inchesToCm(f.min), max: inchesToCm(f.max) }) : t("measurements.range", { min: f.min, max: f.max });
          const asInches = toInches(typed[f.key] ?? "");
          return (
            <div key={f.key}>
              <Field
                label={`${i + 1}. ${t(`m.${f.key}.label`)} ${t(`measurements.unit.${unit}`)}`}
                help={`${t(`m.${f.key}.hint`)} · ${range}`}
                inputMode="decimal"
                maxLength={6}
                required
                value={typed[f.key] ?? ""}
                onChange={(e) => setTyped((now) => ({ ...now, [f.key]: e.target.value }))}
                error={fieldError(state, t, f.key)}
              />
              <input type="hidden" name={f.key} value={asInches} />
              {unit === "cm" && asInches !== typed[f.key] && asInches !== "" ? <p className="type-label mt-1 text-muted">{t("measurements.unit.saved", { inches: asInches })}</p> : null}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-48">
          <Submit label={t("measurements.save")} pendingLabel={t("measurements.saving")} />
        </div>
        <ButtonLink href="/account/measurements" variant="secondary">
          {t("measurements.cancel")}
        </ButtonLink>
      </div>
    </form>
  );
}

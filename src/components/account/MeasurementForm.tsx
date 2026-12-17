"use client";

import { useActionState, useMemo } from "react";
import { FormMessage, Submit, fieldError } from "@/components/auth/formParts";
import { ButtonLink } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { makeTranslate } from "@/lib/translate";
import { saveProfileAction } from "@/modules/account/actions";
import { idle } from "@/modules/auth/formState";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";

type Initial = { id: string; version: number; name: string; inches: Record<string, string> };

/** One measurement profile: a name and the ten blouse measurements in quarter-inch steps. */
export function MeasurementForm({ copy, initial }: { copy: Record<string, string>; initial: Initial | null }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(saveProfileAction, idle);
  const value = (key: string, fallback: string) => state.values?.[key] ?? fallback;
  return (
    <form action={action} noValidate className="flex max-w-2xl flex-col gap-5">
      <FormMessage state={state} t={t} />
      {initial ? (
        <>
          <input type="hidden" name="id" value={initial.id} />
          <input type="hidden" name="version" value={initial.version} />
        </>
      ) : null}
      <Field name="name" label={t("measurements.name")} help={t("measurements.name.help")} maxLength={60} required defaultValue={value("name", initial?.name ?? "")} error={fieldError(state, t, "name")} />
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        {MEASUREMENT_FIELDS.map((f) => (
          <Field
            key={f.key}
            name={f.key}
            label={`${t(`m.${f.key}.label`)} ${t("measurements.unit")}`}
            help={`${t(`m.${f.key}.hint`)} · ${t("measurements.range", { min: f.min, max: f.max })}`}
            inputMode="decimal"
            maxLength={5}
            required
            defaultValue={value(f.key, initial?.inches[f.key] ?? "")}
            error={fieldError(state, t, f.key)}
          />
        ))}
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

"use client";

import { Field } from "@/components/ui/Field";
import { STATES, type AddressData } from "@/modules/checkout/contracts";
import { cn } from "@/lib/cn";
import type { Translate } from "@/lib/translate";
import { LocateButton } from "./LocateButton";

export type AddressDraft = Record<keyof AddressData, string>;
export const EMPTY_ADDRESS: AddressDraft = { recipientName: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "" };

/** One address form, used for delivery and again for billing. Errors arrive keyed `<prefix>.<field>`. */
export function AddressFields({
  prefix,
  value,
  onChange,
  errors,
  t,
}: {
  prefix: string;
  value: AddressDraft;
  onChange: (next: AddressDraft) => void;
  errors: Record<string, string>;
  t: Translate;
}) {
  const set = (key: keyof AddressDraft) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  const err = (key: keyof AddressDraft) => (errors[`${prefix}.${key}`] ? t(`err.${errors[`${prefix}.${key}`]}`) : undefined);
  const stateError = err("state");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {prefix === "address" ? <LocateButton value={value} onChange={onChange} t={t} /> : null}
      <Field id={`${prefix}-name`} label={t("f.name")} autoComplete="name" value={value.recipientName} onChange={set("recipientName")} error={err("recipientName")} className="sm:col-span-2" />
      <Field id={`${prefix}-phone`} label={t("f.phone")} help={t("f.phone.help")} type="tel" inputMode="numeric" maxLength={10} autoComplete="tel-national" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value.replace(/\D/g, "") })} error={err("phone")} className="sm:col-span-2" />
      <Field id={`${prefix}-line1`} label={t("f.line1")} autoComplete="address-line1" value={value.line1} onChange={set("line1")} error={err("line1")} className="sm:col-span-2" />
      <Field id={`${prefix}-line2`} label={t("f.line2")} autoComplete="address-line2" value={value.line2} onChange={set("line2")} error={err("line2")} className="sm:col-span-2" />
      <Field id={`${prefix}-city`} label={t("f.city")} autoComplete="address-level2" value={value.city} onChange={set("city")} error={err("city")} />
      <div className="flex flex-col">
        <label htmlFor={`${prefix}-state`} className="type-label mb-2 font-medium text-ink">
          {t("f.state")}
        </label>
        <select
          id={`${prefix}-state`}
          autoComplete="address-level1"
          value={value.state}
          onChange={set("state")}
          aria-invalid={stateError ? true : undefined}
          aria-describedby={stateError ? `${prefix}-state-error` : undefined}
          className={cn("type-body min-h-11 rounded-control border bg-ivory px-3 py-2 text-ink", stateError ? "border-2 border-error" : "border-field-border")}
        >
          <option value="">{t("f.state.choose")}</option>
          {STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {stateError ? (
          <p id={`${prefix}-state-error`} className="type-label mt-2 font-medium text-error">
            {stateError}
          </p>
        ) : null}
      </div>
      <Field id={`${prefix}-pin`} label={t("f.pincode")} inputMode="numeric" maxLength={6} autoComplete="postal-code" value={value.pincode} onChange={(e) => onChange({ ...value, pincode: e.target.value.replace(/\D/g, "") })} error={err("pincode")} />
    </div>
  );
}

"use client";

import { useActionState, useMemo, useState } from "react";
import { AddressFields, type AddressDraft } from "@/components/checkout/AddressFields";
import { FormMessage, Submit } from "@/components/auth/formParts";
import { ButtonLink } from "@/components/ui/Button";
import { makeTranslate } from "@/lib/translate";
import { saveAddressAction } from "@/modules/account/actions";
import { ADDRESS_LABELS, type AddressLabel } from "@/modules/account/rules";
import { idle } from "@/modules/auth/formState";

type Initial = AddressDraft & { id: string; version: number; label: AddressLabel };

/** Add or edit one address. The fields are the same ones checkout uses, so a saved address fits there exactly. */
export function AddressForm({ copy, initial }: { copy: Record<string, string>; initial: Initial | null }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(saveAddressAction, idle);
  const [label, setLabel] = useState<AddressLabel>(initial?.label ?? "Home");
  const [draft, setDraft] = useState<AddressDraft>(
    initial
      ? { recipientName: initial.recipientName, phone: initial.phone, line1: initial.line1, line2: initial.line2, city: initial.city, state: initial.state, pincode: initial.pincode }
      : { recipientName: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "" },
  );
  // The checkout fields read errors as "<prefix>.<field>".
  const errors = Object.fromEntries(Object.entries(state.fields ?? {}).map(([k, v]) => [`address.${k}`, v]));
  return (
    <form action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormMessage state={state} t={t} />
      {initial ? (
        <>
          <input type="hidden" name="id" value={initial.id} />
          <input type="hidden" name="version" value={initial.version} />
        </>
      ) : null}
      {Object.entries(draft).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <fieldset>
        <legend className="type-label mb-2 font-medium text-ink">{t("addresses.label")}</legend>
        <div className="flex flex-wrap gap-3">
          {ADDRESS_LABELS.map((value) => (
            <label key={value} className={`type-body inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-4 ${label === value ? "border-peacock bg-sage" : "border-field-border"}`}>
              <input type="radio" name="label" value={value} checked={label === value} onChange={() => setLabel(value)} className="size-4 accent-peacock" />
              {t(`addresses.label.${value}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <AddressFields prefix="address" value={draft} onChange={setDraft} errors={errors} t={t} />
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-48">
          <Submit label={t("addresses.save")} pendingLabel={t("addresses.saving")} />
        </div>
        <ButtonLink href="/account/addresses" variant="secondary">
          {t("addresses.cancel")}
        </ButtonLink>
      </div>
    </form>
  );
}

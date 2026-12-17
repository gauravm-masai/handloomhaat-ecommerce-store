"use client";

import { useActionState, useMemo, useState } from "react";
import { AddressFields, type AddressDraft } from "@/components/checkout/AddressFields";
import { FormMessage, Submit } from "@/components/auth/formParts";
import { ButtonLink } from "@/components/ui/Button";
import { makeTranslate } from "@/lib/translate";
import { saveAddressAction } from "@/modules/account/actions";
import { idle } from "@/modules/auth/formState";

type Initial = AddressDraft & { id: string; version: number };

/** Add or edit one address. The fields are the same ones checkout uses, so a saved address fits there exactly. */
export function AddressForm({ copy, initial }: { copy: Record<string, string>; initial: Initial | null }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(saveAddressAction, idle);
  const [draft, setDraft] = useState<AddressDraft>(
    initial ?? { recipientName: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "" },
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

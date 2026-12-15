"use client";

import Link from "next/link";
import { useActionState, useMemo } from "react";
import { Field } from "@/components/ui/Field";
import { makeTranslate } from "@/lib/translate";
import { registerAction } from "@/modules/auth/actions";
import { idle } from "@/modules/auth/formState";
import { FormMessage, PasswordField, Submit, fieldError } from "./formParts";

/** Name, email, date of birth and a password typed twice. Nothing is pre-ticked: no marketing, no AI consent. */
export function RegisterForm({ copy, next, today, signInHref }: { copy: Record<string, string>; next: string; today: string; signInHref: string }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(registerAction, idle);
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} t={t} />
      <Field name="name" label={t("name.label")} autoComplete="name" required defaultValue={state.values?.name} error={fieldError(state, t, "name")} />
      <Field name="email" type="email" label={t("email.label")} autoComplete="email" inputMode="email" required defaultValue={state.values?.email} error={fieldError(state, t, "email") ?? fieldError(state, t, "taken")} />
      <Field
        name="birthDate"
        type="date"
        label={t("dob.label")}
        help={t("dob.help")}
        autoComplete="bday"
        min="1900-01-01"
        max={today}
        required
        defaultValue={state.values?.birthDate}
        error={fieldError(state, t, "birthDate")}
      />
      <PasswordField t={t} name="password" label={t("password.label")} help={t("password.help")} autoComplete="new-password" required error={fieldError(state, t, "password")} />
      <PasswordField t={t} name="confirm" label={t("confirm.label")} autoComplete="new-password" required error={fieldError(state, t, "confirm")} />
      <Submit label={t("register.submit")} pendingLabel={t("register.pending")} />
      <p className="type-body border-t border-field-border pt-5">
        {t("register.have")}{" "}
        <Link href={signInHref} className="font-semibold text-action underline underline-offset-4">
          {t("register.signin")}
        </Link>
      </p>
    </form>
  );
}

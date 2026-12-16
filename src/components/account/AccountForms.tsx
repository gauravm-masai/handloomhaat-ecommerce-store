"use client";

import { useActionState, useMemo } from "react";
import { Field } from "@/components/ui/Field";
import { makeTranslate } from "@/lib/translate";
import { forget } from "@/components/stylist/memory";
import { changePasswordAction, closeAccountAction, signOutAction, updateProfileAction } from "@/modules/auth/actions";
import { idle } from "@/modules/auth/formState";
import { FormMessage, PasswordField, Submit, fieldError } from "@/components/auth/formParts";

type Copy = Record<string, string>;

export function ProfileForm({ copy, name, email, birthDate }: { copy: Copy; name: string; email: string; birthDate: string }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(updateProfileAction, idle);
  return (
    <form action={action} className="flex max-w-md flex-col gap-5" noValidate>
      <FormMessage state={state} t={t} />
      <Field name="name" label={t("name.label")} autoComplete="name" required defaultValue={state.values?.name ?? name} error={fieldError(state, t, "name")} />
      <Field label={t("email.label")} value={email} readOnly help={t("account.profile.email.help")} />
      <Field label={t("dob.label")} value={birthDate} readOnly help={t("account.profile.dob.help")} />
      <Submit label={t("account.profile.save")} pendingLabel={t("account.profile.saving")} />
    </form>
  );
}

export function PasswordForm({ copy }: { copy: Copy }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(changePasswordAction, idle);
  return (
    <form action={action} className="flex max-w-md flex-col gap-5" noValidate>
      <FormMessage state={state} t={t} />
      <PasswordField t={t} name="current" label={t("account.password.current")} autoComplete="current-password" required error={fieldError(state, t, "current")} />
      <PasswordField t={t} name="password" label={t("reset.new")} help={t("password.help")} autoComplete="new-password" required error={fieldError(state, t, "password")} />
      <PasswordField t={t} name="confirm" label={t("confirm.label")} autoComplete="new-password" required error={fieldError(state, t, "confirm")} />
      <Submit label={t("account.password.submit")} pendingLabel={t("account.password.pending")} />
    </form>
  );
}

export function CloseForm({ copy }: { copy: Copy }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(closeAccountAction, idle);
  const confirmError = fieldError(state, t, "confirm");
  return (
    <form action={action} className="flex max-w-md flex-col gap-5" noValidate>
      <FormMessage state={state} t={t} />
      <PasswordField t={t} name="password" label={t("account.password.current")} autoComplete="current-password" required error={fieldError(state, t, "password")} />
      <div>
        <label className="type-body flex items-start gap-3">
          <input type="checkbox" name="confirm" aria-invalid={confirmError ? true : undefined} className="mt-1 size-5 shrink-0 accent-peacock" />
          <span>{t("account.close.confirm")}</span>
        </label>
        {confirmError ? <p className="type-label mt-2 font-medium text-error">{confirmError}</p> : null}
      </div>
      <Submit label={t("account.close.submit")} pendingLabel={t("account.close.pending")} variant="secondary" />
    </form>
  );
}

export function SignOutButton({ label }: { label: string }) {
  return (
    // The stylist conversation in this tab ends with the session.
    <form action={signOutAction} onSubmit={forget}>
      <Submit label={label} pendingLabel={label} variant="secondary" />
    </form>
  );
}

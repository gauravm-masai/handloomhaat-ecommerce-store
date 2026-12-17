"use client";

import Link from "next/link";
import { useActionState, useMemo } from "react";
import { Field } from "@/components/ui/Field";
import { makeTranslate } from "@/lib/translate";
import { signInAction } from "@/modules/auth/actions";
import { idle } from "@/modules/auth/formState";
import { FormMessage, PasswordField, Submit, useFieldErrors } from "./formParts";

/** Email and password. A failure says the same thing every time and keeps the email typed. */
export function SignInForm({ copy, next, registerHref, forgotHref }: { copy: Record<string, string>; next: string; registerHref: string; forgotHref: string }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(signInAction, idle);
  const { ref: formRef, onChange: onFormChange, error: fieldMessage } = useFieldErrors(state);
  return (
    <form ref={formRef} onChange={onFormChange} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} t={t} />
      <Field name="email" type="email" label={t("email.label")} autoComplete="email" inputMode="email" required defaultValue={state.values?.email} error={fieldMessage("email", t)} />
      <PasswordField t={t} name="password" label={t("password.label")} autoComplete="current-password" required resetKey={state} error={fieldMessage("password", t)} />
      <Submit label={t("signin.submit")} pendingLabel={t("signin.pending")} />
      <p className="type-body">
        <Link href={forgotHref} className="text-action underline underline-offset-4">
          {t("signin.forgot")}
        </Link>
      </p>
      <p className="type-body border-t border-field-border pt-5">
        {t("signin.new")}{" "}
        <Link href={registerHref} className="font-semibold text-action underline underline-offset-4">
          {t("signin.create")}
        </Link>
      </p>
    </form>
  );
}

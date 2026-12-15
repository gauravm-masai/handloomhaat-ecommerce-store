"use client";

import Link from "next/link";
import { useActionState, useMemo } from "react";
import { Field } from "@/components/ui/Field";
import { makeTranslate } from "@/lib/translate";
import { requestResetAction, resetPasswordAction } from "@/modules/auth/actions";
import { idle } from "@/modules/auth/formState";
import { FormMessage, PasswordField, Submit, fieldError } from "./formParts";

/** Ask for a reset link. The reply is the same for every email. */
export function ForgotForm({ copy, signInHref }: { copy: Record<string, string>; signInHref: string }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(requestResetAction, idle);
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage state={state} t={t} />
      <Field name="email" type="email" label={t("email.label")} autoComplete="email" inputMode="email" required defaultValue={state.values?.email} />
      <Submit label={t("forgot.submit")} pendingLabel={t("forgot.pending")} />
      <p className="type-body">
        <Link href={signInHref} className="text-action underline underline-offset-4">
          {t("forgot.back")}
        </Link>
      </p>
    </form>
  );
}

/** Choose a new password from a link. The link is read once on the server. */
export function ResetForm({ copy, token, signInHref, forgotHref }: { copy: Record<string, string>; token: string; signInHref: string; forgotHref: string }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(resetPasswordAction, idle);
  if (state.status === "done") {
    return (
      <div className="flex flex-col gap-5">
        <FormMessage state={state} t={t} />
        <Link href={signInHref} className="type-body font-semibold text-action underline underline-offset-4">
          {t("reset.signin")}
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="token" value={token} />
      <FormMessage state={state} t={t} />
      {state.message === "reset.invalid" ? (
        <Link href={forgotHref} className="type-body text-action underline underline-offset-4">
          {t("reset.again")}
        </Link>
      ) : null}
      <PasswordField t={t} name="password" label={t("reset.new")} help={t("password.help")} autoComplete="new-password" required error={fieldError(state, t, "password")} />
      <PasswordField t={t} name="confirm" label={t("confirm.label")} autoComplete="new-password" required error={fieldError(state, t, "confirm")} />
      <Submit label={t("reset.submit")} pendingLabel={t("reset.pending")} />
    </form>
  );
}

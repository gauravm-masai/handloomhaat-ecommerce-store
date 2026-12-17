"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, type FormEvent } from "react";
import { Field } from "@/components/ui/Field";
import { makeTranslate } from "@/lib/translate";
import { registerAction } from "@/modules/auth/actions";
import { idle } from "@/modules/auth/formState";
import { FormMessage, PasswordField, Submit, useFieldErrors } from "./formParts";

/** Name, email, date of birth and a password typed twice. Nothing is pre-ticked: no marketing, no AI consent. */
export function RegisterForm({ copy, next, today, signInHref }: { copy: Record<string, string>; next: string; today: string; signInHref: string }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const [state, action] = useActionState(registerAction, idle);
  const { ref: formRef, onChange: onFormChange, error: fieldMessage } = useFieldErrors(state);
  // Checked here first, so a typing slip in the confirmation does not send the form and wipe both passwords.
  const [confirmProblem, setConfirmProblem] = useState<string>();
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirm") ?? "");
    const problem = !confirm ? "error.confirmRequired" : password !== confirm ? "error.confirm" : undefined;
    // An empty or weak password is for the server to describe; only the confirmation is judged here.
    if (!problem) return;
    if (problem === "error.confirmRequired" || password.length >= 8) {
      event.preventDefault();
      setConfirmProblem(problem);
      event.currentTarget.querySelector<HTMLInputElement>('input[name="confirm"]')?.focus();
    }
  };
  return (
    <form ref={formRef} onChange={(e) => {
        onFormChange(e);
        if (["confirm", "password"].includes((e.target as unknown as HTMLInputElement).name)) setConfirmProblem(undefined);
      }} onSubmit={onSubmit} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} t={t} />
      <Field name="name" label={t("name.label")} autoComplete="name" required defaultValue={state.values?.name} error={fieldMessage("name", t)} />
      <Field name="email" type="email" label={t("email.label")} autoComplete="email" inputMode="email" required defaultValue={state.values?.email} error={fieldMessage("email", t)} />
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
        error={fieldMessage("birthDate", t)}
      />
      <PasswordField t={t} name="password" label={t("password.label")} help={t("password.help")} autoComplete="new-password" required error={fieldMessage("password", t)} />
      <PasswordField t={t} name="confirm" label={t("confirm.label")} autoComplete="new-password" required error={confirmProblem ? t(confirmProblem) : fieldMessage("confirm", t)} />
      <Submit label={t("register.submit")} pendingLabel={t("register.pending")} />
      <p className="type-label text-muted">
        {t("register.legal.before")}{" "}
        <Link href="/terms" className="text-action underline underline-offset-4">
          {t("register.legal.terms")}
        </Link>{" "}
        {t("register.legal.and")}{" "}
        <Link href="/privacy" className="text-action underline underline-offset-4">
          {t("register.legal.privacy")}
        </Link>
        .
      </p>
      <p className="type-body border-t border-field-border pt-5">
        {t("register.have")}{" "}
        <Link href={signInHref} className="font-semibold text-action underline underline-offset-4">
          {t("register.signin")}
        </Link>
      </p>
    </form>
  );
}

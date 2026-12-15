"use client";

import { useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import type { Translate } from "@/lib/translate";
import type { FormState } from "@/modules/auth/formState";

/** The form's submit button. It disables itself while sending, so a double click cannot send twice. */
export function Submit({ label, pendingLabel, variant }: { label: string; pendingLabel: string; variant?: "primary" | "secondary" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} pending={pending} pendingLabel={pendingLabel} className="w-full">
      {label}
    </Button>
  );
}

/** A password box with a show/hide button. It never keeps the value after the form is sent. */
export function PasswordField({
  t,
  label,
  error,
  help,
  autoComplete,
  ...rest
}: { t: Translate; label: string; error?: string; help?: string; autoComplete: "current-password" | "new-password" } & Omit<
  ComponentProps<typeof Field>,
  "label" | "error" | "help" | "type" | "autoComplete"
>) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <Field {...rest} label={label} error={error} help={help} type={shown ? "text" : "password"} autoComplete={autoComplete} spellCheck={false} autoCapitalize="none" />
      <button
        type="button"
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
        className="type-label mt-2 min-h-11 text-action underline underline-offset-4"
      >
        {shown ? t("password.hide") : t("password.show")}
      </button>
    </div>
  );
}

/** A message about the whole form. Errors interrupt a screen reader; confirmations wait their turn. */
export function FormMessage({ state, t }: { state: FormState; t: Translate }) {
  if (!state.message) return <div role="status" aria-live="polite" />;
  const failed = state.status === "error";
  return (
    <div
      role={failed ? "alert" : "status"}
      className={failed ? "type-body rounded-control border-2 border-error bg-ivory p-3 text-error" : "type-body rounded-control border border-peacock bg-sage p-3 text-peacock"}
    >
      {t(state.message)}
    </div>
  );
}

/** The copy for one field's error, when the last reply named one. */
export const fieldError = (state: FormState, t: Translate, name: string) => (state.fields?.[name] ? t(state.fields[name]) : undefined);

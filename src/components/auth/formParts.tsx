"use client";

import { useEffect, useRef, useState, type ComponentProps, type FormEvent } from "react";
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

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {off ? <path d="M4 4l16 16" /> : null}
    </svg>
  );
}

/**
 * A password box with an eye button inside it. It never keeps the value after the form is sent.
 * Changing `resetKey` (for example after a failed sign-in) hides the password again.
 */
export function PasswordField({
  t,
  label,
  error,
  help,
  autoComplete,
  resetKey,
  ...rest
}: { t: Translate; label: string; error?: string; help?: string; resetKey?: unknown; autoComplete: "current-password" | "new-password" } & Omit<
  ComponentProps<typeof Field>,
  "label" | "error" | "help" | "type" | "autoComplete" | "endAdornment"
>) {
  // The choice belongs to one reply: a new reply (resetKey) puts the password back to hidden.
  const [choice, setChoice] = useState<{ key: unknown; shown: boolean }>({ key: resetKey, shown: false });
  const shown = choice.key === resetKey && choice.shown;
  const setShown = (next: boolean) => setChoice({ key: resetKey, shown: next });
  return (
    <Field
      {...rest}
      label={label}
      error={error}
      help={help}
      type={shown ? "text" : "password"}
      autoComplete={autoComplete}
      spellCheck={false}
      autoCapitalize="none"
      endAdornment={
        <button
          type="button"
          aria-pressed={shown}
          aria-label={shown ? t("password.hide") : t("password.show")}
          onClick={() => setShown(!shown)}
          className="flex h-11 w-11 items-center justify-center text-ink"
        >
          <EyeIcon off={shown} />
        </button>
      }
    />
  );
}

/**
 * Keeps field errors in step with what the shopper is doing. An error goes as soon as its
 * field is edited, and when a new reply arrives with errors the first invalid field is
 * scrolled into view and focused. Attach `ref` and `onChange` to the form.
 */
export function useFieldErrors(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  const [cleared, setCleared] = useState<{ state: FormState; names: string[] }>({ state, names: [] });
  const names = cleared.state === state ? cleared.names : [];
  useEffect(() => {
    if (state.status !== "error" || !state.fields) return;
    const first = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    first?.scrollIntoView({ block: "center" });
    first?.focus({ preventScroll: true });
  }, [state]);
  return {
    ref,
    onChange: (event: FormEvent<HTMLFormElement>) => {
      const name = (event.target as HTMLInputElement).name;
      if (name) setCleared((c) => ({ state, names: [...(c.state === state ? c.names : []), name] }));
    },
    error: (name: string, t: Translate) => (names.includes(name) ? undefined : fieldError(state, t, name)),
  };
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

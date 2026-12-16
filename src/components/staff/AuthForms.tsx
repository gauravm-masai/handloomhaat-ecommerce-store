"use client";

import Link from "next/link";
import { useActionState, useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { changeStaffPasswordAction, setPasswordAction, staffSignInAction, type StaffFormState } from "@/modules/staff-auth/actions";
import { Alert, Note, textButton } from "./ui";

const start: StaffFormState = {};

function Submit({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="accent" pending={pending} pendingLabel={pendingLabel} className="w-full">
      {label}
    </Button>
  );
}

function Password(props: Omit<ComponentProps<typeof Field>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <Field {...props} type={shown ? "text" : "password"} spellCheck={false} autoCapitalize="none" required />
      <button type="button" aria-pressed={shown} onClick={() => setShown((v) => !v)} className={textButton}>
        {shown ? "Hide" : "Show"} <span className="sr-only">{props.label.toLowerCase()}</span>
      </button>
    </div>
  );
}

export function StaffSignInForm({ expired }: { expired: boolean }) {
  const [state, action] = useActionState(staffSignInAction, start);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error ? <Alert>{state.error}</Alert> : expired ? <Alert>Your staff session has ended. Sign in again to continue.</Alert> : null}
      <Field name="email" type="email" label="Staff email" autoComplete="username" required defaultValue={state.email} key={state.email} />
      <Password name="password" label="Password" autoComplete="current-password" />
      <Submit label="Sign in" pendingLabel="Signing in…" />
    </form>
  );
}

const rules = "At least 8 characters. Common passwords are refused.";

export function SetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(setPasswordAction, start);
  if (state.done) {
    return (
      <>
        <Note>Your password is set. Other sessions have been signed out.</Note>
        <Link href="/internal" className={textButton}>
          Go to staff sign-in
        </Link>
      </>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error ? <Alert>{state.error}</Alert> : null}
      <input type="hidden" name="token" value={token} />
      <Password name="password" label="New password" help={rules} autoComplete="new-password" />
      <Password name="confirm" label="Confirm password" autoComplete="new-password" />
      <Submit label="Set password" pendingLabel="Saving…" />
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changeStaffPasswordAction, start);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.done ? <Note>Password changed. Other sessions have been signed out.</Note> : null}
      {state.error ? <Alert>{state.error}</Alert> : null}
      <Password name="current" label="Current password" autoComplete="current-password" />
      <Password name="password" label="New password" help={rules} autoComplete="new-password" />
      <Password name="confirm" label="Confirm password" autoComplete="new-password" />
      <Submit label="Change password" pendingLabel="Saving…" />
    </form>
  );
}

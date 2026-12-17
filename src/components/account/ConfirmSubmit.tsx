"use client";

import { useFormStatus } from "react-dom";

/** A text-style submit button that asks first. Cancelling the question sends nothing. */
export function ConfirmSubmit({ label, question, className }: { label: string; question: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(question)) e.preventDefault();
      }}
      className={className}
    >
      {label}
    </button>
  );
}

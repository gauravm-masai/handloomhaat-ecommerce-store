"use client";

import { useActionState, useState } from "react";
import { subscribeAction, type SubscribeState } from "@/modules/newsletter/actions";

type Copy = {
  label: string;
  placeholder: string;
  submit: string;
  pending: string;
  messages: Record<"subscribed" | "duplicate" | "invalid" | "failed", string>;
};

/** Footer sign-up. The entered address is kept after an error, and the button cannot be pressed twice. */
export function NewsletterForm({ copy }: { copy: Copy }) {
  // Held here because React empties an uncontrolled form after every submit; only a success should clear it.
  const [email, setEmail] = useState("");
  const [state, action, pending] = useActionState<SubscribeState, FormData>(async (previous, form) => {
    const result = await subscribeAction(previous, form);
    if (result.kind === "subscribed") setEmail("");
    return result;
  }, { kind: "idle" });
  const failed = state.kind === "invalid" || state.kind === "failed";
  return (
    <form action={action} noValidate className="flex flex-col gap-2">
      <label htmlFor="newsletter-email" className="type-label font-medium">
        {copy.label}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={copy.placeholder}
          aria-invalid={failed || undefined}
          aria-describedby="newsletter-status"
          className="type-body min-h-11 min-w-0 flex-1 rounded-control border border-ivory bg-ivory px-3 py-2 text-ink placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="type-body min-h-11 rounded-control border border-ivory bg-transparent px-5 py-2 font-semibold text-ivory hover:bg-ivory hover:text-peacock disabled:opacity-60"
        >
          {pending ? copy.pending : copy.submit}
        </button>
      </div>
      <p id="newsletter-status" role={failed ? "alert" : "status"} className="type-label min-h-5">
        {state.kind === "idle" ? "" : copy.messages[state.kind]}
      </p>
    </form>
  );
}

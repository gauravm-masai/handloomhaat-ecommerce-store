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
    <form action={action} noValidate className="relative">
      <label htmlFor="newsletter-email" className="sr-only">
        {copy.label}
      </label>
      <div className="flex gap-2">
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
          className="w-52 min-w-0 rounded-[2px] border border-ivory bg-ivory px-3 py-1.5 text-[13px] text-ink placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="rounded-control border border-ivory bg-transparent px-3 py-1.5 text-[13px] font-semibold text-ivory hover:bg-ivory hover:text-peacock disabled:opacity-60"
        >
          {pending ? copy.pending : copy.submit}
        </button>
      </div>
      <p id="newsletter-status" role={failed ? "alert" : "status"} className="absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded-[2px] bg-peacock text-[13px] empty:hidden">
        {state.kind === "idle" ? "" : copy.messages[state.kind]}
      </p>
    </form>
  );
}

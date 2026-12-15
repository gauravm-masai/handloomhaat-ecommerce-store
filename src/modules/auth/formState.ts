// What a form action hands back to its form. Kept out of actions.ts because a
// "use server" file may export only functions.

export type FormState = {
  status: "idle" | "error" | "done";
  /** A copy key for a message about the whole form. */
  message?: string;
  /** Copy keys for single fields. */
  fields?: Record<string, string>;
  /** What to refill: never a password. */
  values?: Record<string, string>;
};

export const idle: FormState = { status: "idle" };

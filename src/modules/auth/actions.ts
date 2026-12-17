"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { getShopperId } from "@/lib/session";
import { getAuth } from "./auth";
import type { FormState } from "./formState";
import { passwordProblem, safeReturnPath } from "./rules";
import { closeAccount, register, requestPasswordReset, resetPassword, signIn, signInProblems, updateProfile } from "./service";

// Forms post here. The reply (see formState.ts) holds copy keys, which the page turns
// into words, and the harmless values to put back in the form. A password is never sent back.

const text = (data: FormData, name: string) => {
  const v = data.get(name);
  return typeof v === "string" ? v : "";
};

export async function signInAction(_: FormState, data: FormData): Promise<FormState> {
  const email = text(data, "email");
  const password = text(data, "password");
  // Mistakes in the entries are named on the field and never count as a failed attempt.
  const fields = signInProblems({ email, password });
  if (Object.keys(fields).length) return { status: "error", fields, values: { email } };
  const result = await signIn({ email, password }, await headers());
  if (!result.ok) return { status: "error", message: "signin.failed", values: { email } };
  revalidatePath("/", "layout");
  redirect(safeReturnPath(text(data, "next")));
}

export async function registerAction(_: FormState, data: FormData): Promise<FormState> {
  const values = { name: text(data, "name"), email: text(data, "email"), birthDate: text(data, "birthDate") };
  const result = await register({ ...values, password: text(data, "password"), confirm: text(data, "confirm") }, await headers());
  if (!result.ok) {
    const fields = Object.fromEntries(Object.entries(result.problems).map(([field, problem]) => [field, `error.${problem}`]));
    return { status: "error", fields, values };
  }
  revalidatePath("/", "layout");
  redirect(safeReturnPath(text(data, "next")));
}

export async function requestResetAction(_: FormState, data: FormData): Promise<FormState> {
  const email = text(data, "email");
  // Same reply whether or not the email has an account.
  await requestPasswordReset(email);
  return { status: "done", message: "forgot.sent", values: { email } };
}

export async function resetPasswordAction(_: FormState, data: FormData): Promise<FormState> {
  const result = await resetPassword({ token: text(data, "token"), password: text(data, "password"), confirm: text(data, "confirm") });
  if (result.ok) return { status: "done", message: "reset.done" };
  if (result.reason === "link") return { status: "error", message: "reset.invalid" };
  return { status: "error", fields: { [result.reason === "confirm" ? "confirm" : "password"]: `error.${result.reason === "confirm" ? "confirm" : result.reason}` } };
}

export async function updateProfileAction(_: FormState, data: FormData): Promise<FormState> {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account");
  const name = text(data, "name");
  const result = await updateProfile(customerId, { name });
  if (!result.ok) return { status: "error", fields: { name: "error.name" }, values: { name } };
  revalidatePath("/account");
  return { status: "done", message: "account.profile.saved", values: { name: name.trim() } };
}

export async function changePasswordAction(_: FormState, data: FormData): Promise<FormState> {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account");
  const current = text(data, "current");
  const next = text(data, "password");
  const weak = passwordProblem(next);
  if (weak) return { status: "error", fields: { password: `error.password.${weak}` } };
  if (next !== text(data, "confirm")) return { status: "error", fields: { confirm: "error.confirm" } };
  try {
    // Better Auth checks the current password, saves the new hash and ends the other sessions.
    await getAuth().api.changePassword({ body: { currentPassword: current, newPassword: next, revokeOtherSessions: true }, headers: await headers() });
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    return { status: "error", fields: { current: "account.password.wrong" } };
  }
  // The session cookie was just renewed, which remounts the form and would lose a message held in it.
  // So the confirmation travels with the redirect and the page shows it.
  redirect("/account/security?notice=password");
}

export async function closeAccountAction(_: FormState, data: FormData): Promise<FormState> {
  const customerId = await getShopperId();
  if (!customerId) redirect("/login?next=/account");
  const result = await closeAccount(customerId, { password: text(data, "password"), confirmed: data.get("confirm") === "on" });
  if (!result.ok) {
    if (result.reason === "password") return { status: "error", fields: { password: "account.password.wrong" } };
    if (result.reason === "confirm") return { status: "error", fields: { confirm: "account.close.confirm.required" } };
    return { status: "error", message: "account.close.open" };
  }
  await clearCookie();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOutAction(): Promise<void> {
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch {
    // Already signed out: the page below still ends as a guest.
  }
  revalidatePath("/", "layout");
  redirect("/login");
}

/** After closing, the session row is gone; this also removes the cookie from the browser. */
async function clearCookie() {
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch {
    // Nothing to clear.
  }
}

"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getStaffAuth } from "./auth";
import { landingPath, SIGN_IN_PATH } from "./landing";
import { changeStaffPassword, setPasswordFromLink, signInStaff, staffPermissions, type SetPasswordResult } from "./service";
import { requireStaff } from "./session";

export type StaffFormState = { error?: string; done?: boolean; email?: string };

const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

const PROBLEMS: Record<Extract<SetPasswordResult, { ok: false }>["reason"], string> = {
  link: "This link has been used or has expired. Ask your Access Administrator for a new one.",
  current: "The current password is not correct.",
  confirm: "The two passwords do not match.",
  short: "Use at least 8 characters.",
  long: "That password is too long.",
  common: "That password is too common. Choose another.",
};

export async function staffSignInAction(_: StaffFormState, data: FormData): Promise<StaffFormState> {
  const email = text(data, "email").slice(0, 254);
  const result = await signInStaff({ email, password: text(data, "password").slice(0, 1000) }, await headers());
  if (!result.ok) return { email, error: "Sign-in unsuccessful. Check your details and try again. After 10 failed attempts, sign-in pauses for 15 minutes." };
  // The new cookie is not readable until the next request, so grants are read by ID.
  redirect(landingPath(await staffPermissions(result.staffId)));
}

export async function staffSignOutAction(): Promise<void> {
  try {
    await getStaffAuth().api.signOut({ headers: await headers() });
  } catch {
    // Already signed out: the sign-in page below is still right.
  }
  redirect(SIGN_IN_PATH);
}

export async function setPasswordAction(_: StaffFormState, data: FormData): Promise<StaffFormState> {
  const result = await setPasswordFromLink({ token: text(data, "token"), password: text(data, "password"), confirm: text(data, "confirm") });
  return result.ok ? { done: true } : { error: PROBLEMS[result.reason] };
}

export async function changeStaffPasswordAction(_: StaffFormState, data: FormData): Promise<StaffFormState> {
  const staff = await requireStaff();
  const result = await changeStaffPassword(staff.id, { current: text(data, "current"), password: text(data, "password"), confirm: text(data, "confirm") }, staff.sessionId);
  return result.ok ? { done: true } : { error: PROBLEMS[result.reason] };
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getShopperId } from "@/lib/session";
import type { FormState } from "@/modules/auth/formState";
import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";
import { deleteMeasurementProfile, makeDefaultAddress, removeAddress, saveAddress, saveConsents, saveMeasurementProfile } from "./service";

// Forms on the My Account pages post here. The shopper comes only from the session.
// Whatever the browser sends is checked again by the service; replies carry copy keys, not words.

const text = (data: FormData, name: string) => {
  const v = data.get(name);
  return typeof v === "string" ? v : "";
};
const numberOrUndefined = (v: string) => (/^\d{1,9}$/.test(v) ? Number(v) : undefined);

async function shopper(next: string): Promise<string> {
  const id = await getShopperId();
  if (!id) redirect(`/login?next=${next}`);
  return id;
}

const ADDRESS_KEYS = ["label", "recipientName", "phone", "line1", "line2", "city", "state", "pincode"] as const;
const READ_ADDRESS = (data: FormData) => Object.fromEntries(ADDRESS_KEYS.map((k) => [k, text(data, k)]));

export async function saveAddressAction(_: FormState, data: FormData): Promise<FormState> {
  const customerId = await shopper("/account/addresses");
  const id = text(data, "id") || null;
  const typed = READ_ADDRESS(data);
  const result = await saveAddress(customerId, id, { ...typed, label: typed.label || undefined, version: numberOrUndefined(text(data, "version")) });
  if (!result.ok) {
    if (result.reason === "invalid") return { status: "error", fields: Object.fromEntries(Object.entries(result.errors ?? {}).map(([k, v]) => [k, v])), values: typed };
    return { status: "error", message: `address.${result.reason}`, values: typed };
  }
  revalidatePath("/account/addresses");
  redirect("/account/addresses?notice=address-saved");
}

export async function makeDefaultAddressAction(data: FormData): Promise<void> {
  const customerId = await shopper("/account/addresses");
  const result = await makeDefaultAddress(customerId, text(data, "id"));
  revalidatePath("/account/addresses");
  redirect(`/account/addresses?notice=${result.ok ? "address-default" : "address-missing"}`);
}

export async function removeAddressAction(data: FormData): Promise<void> {
  const customerId = await shopper("/account/addresses");
  const result = await removeAddress(customerId, text(data, "id"));
  revalidatePath("/account/addresses");
  redirect(`/account/addresses?notice=${result.ok ? "address-removed" : "address-missing"}`);
}

export async function saveProfileAction(_: FormState, data: FormData): Promise<FormState> {
  const customerId = await shopper("/account/measurements");
  const id = text(data, "id") || null;
  const name = text(data, "name");
  const values = Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f.key, text(data, f.key)]));
  const result = await saveMeasurementProfile(customerId, id, { name, values, version: numberOrUndefined(text(data, "version")) });
  if (!result.ok) {
    const refill = { name, ...values };
    if (result.reason === "name") return { status: "error", fields: { name: "error.name" }, values: refill };
    if (result.reason === "duplicate") return { status: "error", fields: { name: "error.duplicate" }, values: refill };
    if (result.reason === "measurements") return { status: "error", fields: Object.fromEntries(Object.entries(result.errors ?? {}).map(([k, v]) => [k, `error.m.${v}`])), values: refill };
    return { status: "error", message: `profile.${result.reason}`, values: refill };
  }
  revalidatePath("/account/measurements");
  redirect("/account/measurements?notice=profile-saved");
}

export async function deleteProfileAction(data: FormData): Promise<void> {
  const customerId = await shopper("/account/measurements");
  const result = await deleteMeasurementProfile(customerId, text(data, "id"));
  revalidatePath("/account/measurements");
  redirect(`/account/measurements?notice=${result.ok ? "profile-removed" : result.reason === "in_bag" ? "profile-in-bag" : "profile-missing"}`);
}

export async function saveConsentsAction(_: FormState, data: FormData): Promise<FormState> {
  const customerId = await shopper("/account/preferences");
  await saveConsents(customerId, { marketing: data.get("marketing") === "on", ai: data.get("ai") === "on", tryOn: data.get("tryOn") === "on" });
  revalidatePath("/account/preferences");
  return { status: "done", message: "prefs.saved" };
}

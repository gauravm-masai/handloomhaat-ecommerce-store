import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { checkMeasurements } from "@/modules/checkout/contracts";
import { MAX_ADDRESSES, MAX_PROFILES, addressInput, addressLabelOf, type AddressLabel, cleanProfileName, consentChanges, sameName, type Consents } from "./rules";

// What the My Account pages read and change. Every function takes the shopper's
// ID from the session (never from the browser) and touches only that shopper's rows.

// ───────────────────────────── Addresses ─────────────────────────────

export type SavedAddress = {
  id: string;
  label: AddressLabel;
  version: number;
  isDefault: boolean;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
};

/** The shopper's own addresses, the default first. */
export async function listAddresses(customerId: string): Promise<SavedAddress[]> {
  const rows = await getDb().address.findMany({ where: { customerId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
  return rows.map((r) => ({ ...r, label: addressLabelOf(r.label), line2: r.line2 ?? "" }));
}

export type AddressOutcome = { ok: true } | { ok: false; reason: "invalid" | "limit" | "stale" | "not_found"; errors?: Record<string, string> };

/** Add an address (id null) or change one of the shopper's own. The first address saved becomes the default. */
export async function saveAddress(customerId: string, id: string | null, raw: unknown): Promise<AddressOutcome> {
  const parsed = addressInput.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, reason: "invalid", errors };
  }
  const { version, ...data } = parsed.data;
  const values = { ...data, line2: data.line2 || null };
  const db = getDb();
  return db.$transaction(async (tx): Promise<AddressOutcome> => {
    // The shopper's row is held, so two saves at once cannot both pass the limit or both become the default.
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    if (id === null) {
      const count = await tx.address.count({ where: { customerId } });
      if (count >= MAX_ADDRESSES) return { ok: false, reason: "limit" };
      await tx.address.create({ data: { customerId, ...values, isDefault: count === 0 } });
      return { ok: true };
    }
    // The version must still be the one the form showed, so an edit in another tab is not silently overwritten.
    const changed = await tx.address.updateMany({ where: { id, customerId, ...(version ? { version } : {}) }, data: { ...values, version: { increment: 1 } } });
    if (changed.count === 1) return { ok: true };
    const exists = await tx.address.findFirst({ where: { id, customerId }, select: { id: true } });
    return { ok: false, reason: exists ? "stale" : "not_found" };
  });
}

/** Make one of the shopper's addresses the default; the previous default is released in the same step. */
export async function makeDefaultAddress(customerId: string, id: string): Promise<AddressOutcome> {
  if (!z.uuid().safeParse(id).success) return { ok: false, reason: "not_found" };
  return getDb().$transaction(async (tx): Promise<AddressOutcome> => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    if (!(await tx.address.findFirst({ where: { id, customerId }, select: { id: true } }))) return { ok: false, reason: "not_found" };
    await tx.address.updateMany({ where: { customerId, isDefault: true }, data: { isDefault: false } });
    await tx.address.update({ where: { id }, data: { isDefault: true } });
    return { ok: true };
  });
}

/** Remove an address. Old orders keep their own copy, so they are unchanged. If it was the default, the newest remaining one takes over. */
export async function removeAddress(customerId: string, id: string): Promise<AddressOutcome> {
  if (!z.uuid().safeParse(id).success) return { ok: false, reason: "not_found" };
  return getDb().$transaction(async (tx): Promise<AddressOutcome> => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    const gone = await tx.address.findFirst({ where: { id, customerId }, select: { isDefault: true } });
    if (!gone) return { ok: false, reason: "not_found" };
    await tx.address.delete({ where: { id } });
    if (gone.isDefault) {
      const next = await tx.address.findFirst({ where: { customerId }, orderBy: { createdAt: "desc" }, select: { id: true } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    return { ok: true };
  });
}

// ─────────────────────────── Measurements ───────────────────────────

export type SavedProfile = { id: string; label: string; version: number; measurements: Record<string, number> };

/** The shopper's own measurement profiles, oldest first. */
export async function listMeasurementProfiles(customerId: string): Promise<SavedProfile[]> {
  const rows = await getDb().measurementProfile.findMany({ where: { customerId }, orderBy: { createdAt: "asc" } });
  return rows.flatMap((r) => {
    const parsed = z.record(z.string(), z.number().int()).safeParse(r.measurements);
    return parsed.success ? [{ id: r.id, label: r.label, version: r.version, measurements: parsed.data }] : [];
  });
}

export type ProfileOutcome =
  | { ok: true }
  | { ok: false; reason: "name" | "duplicate" | "limit" | "measurements" | "stale" | "not_found" | "in_bag"; errors?: Record<string, string> };

/**
 * Save a profile: all ten measurements, whole quarter-inches, each in range, underbust
 * not above bust. A profile is complete so it can fill any stitched saree later. Editing
 * raises its version; bag lines made from the old version keep their own copy of the numbers.
 */
export async function saveMeasurementProfile(
  customerId: string,
  id: string | null,
  input: { name: string; values: Record<string, string>; version?: number },
): Promise<ProfileOutcome> {
  const label = cleanProfileName(input.name);
  if (!label) return { ok: false, reason: "name" };
  const checked = checkMeasurements(input.values, false);
  if (!checked.ok) return { ok: false, reason: "measurements", errors: checked.errors };

  return getDb().$transaction(async (tx): Promise<ProfileOutcome> => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    const all = await tx.measurementProfile.findMany({ where: { customerId }, select: { id: true, label: true } });
    if (all.some((p) => p.id !== id && sameName(p.label, label))) return { ok: false, reason: "duplicate" };
    if (id === null) {
      if (all.length >= MAX_PROFILES) return { ok: false, reason: "limit" };
      await tx.measurementProfile.create({ data: { customerId, label, measurements: checked.quarters } });
      return { ok: true };
    }
    const changed = await tx.measurementProfile.updateMany({
      where: { id, customerId, ...(input.version ? { version: input.version } : {}) },
      data: { label, measurements: checked.quarters, version: { increment: 1 } },
    });
    if (changed.count === 1) return { ok: true };
    return { ok: false, reason: all.some((p) => p.id === id) ? "stale" : "not_found" };
  });
}

/** Delete a profile, unless a line in the shopper's bag was made from it (change that line first). */
export async function deleteMeasurementProfile(customerId: string, id: string): Promise<ProfileOutcome> {
  if (!z.uuid().safeParse(id).success) return { ok: false, reason: "not_found" };
  return getDb().$transaction(async (tx): Promise<ProfileOutcome> => {
    await tx.$queryRaw`SELECT id FROM customer WHERE id = ${customerId}::uuid FOR UPDATE`;
    if (!(await tx.measurementProfile.findFirst({ where: { id, customerId }, select: { id: true } }))) return { ok: false, reason: "not_found" };
    const inBag = await tx.cartLine.count({ where: { customerId, configSnapshot: { path: ["profile", "id"], equals: id } } });
    if (inBag > 0) return { ok: false, reason: "in_bag" };
    await tx.measurementProfile.delete({ where: { id } });
    return { ok: true };
  });
}


// ───────────────────────────── Preferences ─────────────────────────────

export async function getConsents(customerId: string): Promise<(Consents & { aiAt: Date | null; tryOnAt: Date | null }) | null> {
  const c = await getDb().customer.findUnique({ where: { id: customerId }, select: { marketingOptIn: true, aiConsentAt: true, tryOnConsentAt: true } });
  return c ? { marketing: c.marketingOptIn, ai: c.aiConsentAt !== null, tryOn: c.tryOnConsentAt !== null, aiAt: c.aiConsentAt, tryOnAt: c.tryOnConsentAt } : null;
}

/**
 * Save the three optional choices independently. A timestamp is written only when its
 * own choice flips, so saving one never touches the others; withdrawing clears it.
 */
export async function saveConsents(customerId: string, after: Consents, now: Date = new Date()): Promise<void> {
  const before = await getConsents(customerId);
  if (!before) return;
  const flipped = consentChanges(before, after);
  await getDb().customer.update({
    where: { id: customerId },
    data: {
      ...(flipped.marketing ? { marketingOptIn: after.marketing } : {}),
      ...(flipped.ai ? { aiConsentAt: after.ai ? now : null } : {}),
      ...(flipped.tryOn ? { tryOnConsentAt: after.tryOn ? now : null } : {}),
    },
  });
}

// ───────────────────────────── Overview ─────────────────────────────

/** How many pieces the shopper has saved. Orders come from the order tracking service. */
export const countSaved = (customerId: string) => getDb().wishlistItem.count({ where: { customerId } });

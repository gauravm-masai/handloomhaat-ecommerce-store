// Plain rules for the My Account pages. No database, so they are tested directly.

import { z } from "zod";
import { addressSchema } from "@/modules/checkout/contracts";

/** Most saved items of each kind. A guard against runaway lists, not a business rule. */
export const MAX_ADDRESSES = 10;
export const MAX_PROFILES = 10;
export const PROFILE_NAME_MAX = 60;

/** One address as typed on the form, plus the version the shopper's screen showed (for a safe edit). */
export const addressInput = addressSchema.extend({ version: z.number().int().min(1).optional() });
export type AddressInput = z.infer<typeof addressInput>;

/** A measurement profile's name: 1 to 60 characters once spaces are tidied. */
export function cleanProfileName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  return name.length >= 1 && name.length <= PROFILE_NAME_MAX ? name : null;
}

/** Two names are the same profile when they match ignoring case and spacing. */
export const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/** Whole quarter-inches back to the text a form shows: 145 becomes "36.25". */
export const quartersToInches = (q: number) => (q / 4).toString();

export type Consents = { marketing: boolean; ai: boolean; tryOn: boolean };

/** Which consent timestamps change when a shopper saves the form: only the ones that flipped. */
export function consentChanges(before: { marketing: boolean; ai: boolean; tryOn: boolean }, after: Consents) {
  return { marketing: before.marketing !== after.marketing, ai: before.ai !== after.ai, tryOn: before.tryOn !== after.tryOn };
}

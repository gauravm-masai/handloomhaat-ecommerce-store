// Plain rules for the My Account pages. No database, so they are tested directly.

import { z } from "zod";
import { addressSchema } from "@/modules/checkout/contracts";

/** Most saved items of each kind. A guard against runaway lists, not a business rule. */
export const MAX_ADDRESSES = 10;
export const MAX_PROFILES = 10;
export const PROFILE_NAME_MAX = 60;

/** The names a shopper can give an address. Older addresses were labelled with their city; those read as "Other". */
export const ADDRESS_LABELS = ["Home", "Office", "Other"] as const;
export type AddressLabel = (typeof ADDRESS_LABELS)[number];
export const addressLabelOf = (stored: string): AddressLabel => (ADDRESS_LABELS as readonly string[]).includes(stored) ? (stored as AddressLabel) : "Other";

/** One address as typed on the form, plus its label and the version the shopper's screen showed (for a safe edit). */
export const addressInput = addressSchema.extend({
  label: z.enum(ADDRESS_LABELS).default("Other"),
  version: z.number().int().min(1).optional(),
});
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

export type LengthUnit = "in" | "cm";
export const readUnit = (v: string | string[] | undefined): LengthUnit => (v === "cm" ? "cm" : "in");

/** Inches to centimetres, to one decimal: 36.25 in is 92.1 cm. */
export const inchesToCm = (inches: number) => Math.round(inches * 2.54 * 10) / 10;

/** Centimetres to the nearest quarter-inch, the step the stitching form keeps: 92 cm is 36.25 in. */
export const cmToQuarterInches = (cm: number) => Math.round((cm / 2.54) * 4) / 4;

/** Whole quarter-inches as text in the chosen unit, without a trailing ".0": 145 is "36.25" in or "92.1" in cm. */
export const showQuarters = (quarters: number, unit: LengthUnit) => (unit === "cm" ? String(inchesToCm(quarters / 4)) : quartersToInches(quarters));

export type Consents = { marketing: boolean; ai: boolean; tryOn: boolean };

/** Which consent timestamps change when a shopper saves the form: only the ones that flipped. */
export function consentChanges(before: { marketing: boolean; ai: boolean; tryOn: boolean }, after: Consents) {
  return { marketing: before.marketing !== after.marketing, ai: before.ai !== after.ai, tryOn: before.tryOn !== after.tryOn };
}

// What the checkout form sends and what the server accepts. No server code in
// here, so the form checks the same rules the server will check again.

import { z } from "zod";
import { isIndianPin } from "@/modules/pricing/quote";

export const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
] as const;

export const PAYMENT_METHODS = ["UPI", "CARD", "NET_BANKING"] as const;
export type Method = (typeof PAYMENT_METHODS)[number];

// ─────────────────────────── Address ───────────────────────────
// A message is a short code. The form turns a code into words from the database.

export const addressSchema = z.object({
  recipientName: z.string().trim().min(2, "required").max(80, "long"),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "phone"),
  line1: z.string().trim().min(3, "required").max(120, "long"),
  line2: z.string().trim().max(120, "long").default(""),
  city: z.string().trim().min(2, "required").max(60, "long"),
  state: z.enum(STATES, "required"),
  pincode: z.string().trim().refine(isIndianPin, "pin"),
});
export type AddressData = z.infer<typeof addressSchema>;

// ───────────────────────── Measurements ─────────────────────────
// PRD-03 J07. Inches in steps of a quarter; stored as whole quarter-inches.

export const MEASUREMENT_FIELDS = [
  { key: "bust", min: 28, max: 52 },
  { key: "underbust", min: 24, max: 48 },
  { key: "waist", min: 22, max: 48 },
  { key: "shoulder", min: 12, max: 18 },
  { key: "armhole", min: 12, max: 24 },
  { key: "sleeveLength", min: 2, max: 24, sleeve: true },
  { key: "upperArm", min: 8, max: 20, sleeve: true },
  { key: "frontNeckDepth", min: 4, max: 10 },
  { key: "backNeckDepth", min: 3, max: 12 },
  { key: "blouseLength", min: 12, max: 18 },
] as const;
export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]["key"];

/** Exact decimal text such as "36.25" to whole quarter-inches (145); null for anything that is not a quarter step. */
export function parseQuarterInches(text: string): number | null {
  const match = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const fraction = (match[2] ?? "0").padEnd(2, "0");
  if (!["00", "25", "50", "75"].includes(fraction)) return null;
  return Number(match[1]) * 4 + Number(fraction) / 25;
}

export type MeasurementError = "required" | "format" | "range" | "underbust";

/** Checks one saree's measurements. A sleeveless blouse needs no sleeve length or upper arm. */
export function checkMeasurements(
  values: Record<string, string | undefined>,
  sleeveless: boolean,
): { ok: true; quarters: Record<string, number> } | { ok: false; errors: Record<string, MeasurementError> } {
  const quarters: Record<string, number> = {};
  const errors: Record<string, MeasurementError> = {};
  for (const field of MEASUREMENT_FIELDS) {
    if (sleeveless && "sleeve" in field) continue;
    const text = (values[field.key] ?? "").trim();
    if (text === "") errors[field.key] = "required";
    else {
      const q = parseQuarterInches(text);
      if (q === null) errors[field.key] = "format";
      else if (q < field.min * 4 || q > field.max * 4) errors[field.key] = "range";
      else quarters[field.key] = q;
    }
  }
  if (!errors.bust && !errors.underbust && quarters.underbust > quarters.bust) errors.underbust = "underbust";
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, quarters };
}

// ──────────────────────────── The form ────────────────────────────

export const giftSchema = z.object({
  wrap: z.boolean(),
  message: z.string().trim().max(200, "long"),
  hidePrices: z.boolean(),
});

const measurementsSchema = z.record(z.string(), z.record(z.string(), z.string().max(12)));

// ──────────────────────────── Benefits ────────────────────────────
// What the shopper asks for. The server decides what it is worth.

export const benefitSelectionSchema = z.object({
  /** An offer code as typed; empty for none. */
  code: z.string().trim().max(40, "long").default(""),
  /** Whole points to spend. */
  points: z.number().int("whole").min(0, "whole").max(10_000_000, "limit").default(0),
  /** Whether to pay with the Diwali gift coupon. */
  gift: z.boolean().default(false),
});
export type BenefitSelection = z.infer<typeof benefitSelectionSchema>;
export const NO_BENEFITS: BenefitSelection = { code: "", points: 0, gift: false };

/** What the checkout page shows about benefits. Built on the server; the browser only displays it. */
export type BenefitView = {
  member: boolean;
  tier: "SILVER" | "GOLD" | "PLATINUM" | null;
  grossPaise: number;
  discountPaise: number;
  pointsPaise: number;
  couponPaise: number;
  payablePaise: number;
  taxPaise: number;
  pointsUsed: number;
  pointsLimit: number;
  pointsAvailable: number;
  giftBalancePaise: number;
  giftLimitPaise: number;
  winner: { name: string; code: string | null; savingPaise: number } | null;
  excluded: { name: string; code: string | null; savingPaise: number } | null;
  /** NONE, APPLIED, EXCLUDED, or REJECTED with the reason code. */
  code: { state: "NONE" | "APPLIED" | "EXCLUDED" | "REJECTED"; reason?: string };
  /** Each bag line's share of the benefits, so the summary can show them. */
  lines: { id: string; discountPaise: number; pointsPaise: number; couponPaise: number; payablePaise: number }[];
};

export const checkoutInputSchema = z.object({
  /** An owned saved address, or null when a new one is entered. */
  addressId: z.uuid().nullable(),
  address: addressSchema.nullable(),
  saveAddress: z.boolean(),
  /** Null: billing is the delivery address. */
  billing: addressSchema.nullable(),
  gift: giftSchema,
  /** Per cart line, the measurement text as typed. */
  measurements: measurementsSchema,
  /** Offer code, points and gift coupon. Optional: leaving it out asks for none. */
  benefits: benefitSelectionSchema.default(NO_BENEFITS),
});
export type CheckoutInput = z.infer<typeof checkoutInputSchema>;

/** A stitched line in the bag: needs one set of measurements. */
export type StitchedLine = { id: string; sleeveless: boolean };

export type CheckoutValidation =
  | { ok: true; data: CheckoutInput; quarters: Record<string, Record<string, number>> }
  | { ok: false; errors: Record<string, string> };

/**
 * One check for the form and the server. Errors are keyed by field, such as
 * "address.pincode" or "measure.<lineId>.bust", with a short code as the value.
 */
export function validateCheckout(raw: unknown, stitched: StitchedLine[]): CheckoutValidation {
  const errors: Record<string, string> = {};
  const parsed = checkoutInputSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors[issue.path.join(".") || "form"] ??= issue.message;
  }

  // Measurements are checked even when the address is wrong, so every problem shows at once.
  const typed = measurementsSchema.safeParse(typeof raw === "object" && raw !== null ? (raw as { measurements?: unknown }).measurements : undefined);
  const entered = typed.success ? typed.data : {};
  const quarters: Record<string, Record<string, number>> = {};
  for (const line of stitched) {
    const result = checkMeasurements(entered[line.id] ?? {}, line.sleeveless);
    if (result.ok) quarters[line.id] = result.quarters;
    else for (const [key, code] of Object.entries(result.errors)) errors[`measure.${line.id}.${key}`] = code;
  }

  if (!parsed.success) return { ok: false, errors };
  const data: CheckoutInput = {
    ...parsed.data,
    // Gift choices that are switched off are dropped, not stored.
    gift: parsed.data.gift.wrap ? parsed.data.gift : { wrap: false, message: "", hidePrices: false },
  };
  if ((data.addressId === null) === (data.address === null)) errors["address"] = "required";
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, data, quarters };
}

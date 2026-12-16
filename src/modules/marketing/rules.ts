// Marketing rules that need no database and no React, shared by the screens, the
// server and the tests (PRD-05).
import { z } from "zod";

export const AUDIENCES = [
  { value: "EVERYONE", label: "Everyone" },
  { value: "SIGNED_IN", label: "Signed-in shoppers" },
  { value: "MEMBERS", label: "All members" },
  { value: "GOLD", label: "Gold & Platinum" },
  { value: "PLATINUM", label: "Platinum" },
] as const;
export type AudienceKey = (typeof AUDIENCES)[number]["value"];
const audienceKeys = AUDIENCES.map((a) => a.value) as [AudienceKey, ...AudienceKey[]];

export type AudienceColumns = { audience: "EVERYONE" | "SIGNED_IN" | "MEMBERS"; minTier: "SILVER" | "GOLD" | "PLATINUM" | null };

export const audienceColumns = (key: AudienceKey): AudienceColumns =>
  key === "GOLD" || key === "PLATINUM" ? { audience: "MEMBERS", minTier: key } : { audience: key, minTier: null };

export const audienceKey = (c: AudienceColumns): AudienceKey => (c.minTier === "GOLD" || c.minTier === "PLATINUM" ? c.minTier : c.audience);
export const audienceLabel = (key: AudienceKey) => AUDIENCES.find((a) => a.value === key)?.label ?? key;

/** Who a manager can preview as. */
export const PERSONAS = [
  { value: "guest", label: "Guest", signedIn: false, tier: null },
  { value: "shopper", label: "Registered shopper", signedIn: true, tier: null },
  { value: "silver", label: "Silver member", signedIn: true, tier: "SILVER" },
  { value: "gold", label: "Gold member", signedIn: true, tier: "GOLD" },
  { value: "platinum", label: "Platinum member", signedIn: true, tier: "PLATINUM" },
] as const;
export const persona = (key: string) => PERSONAS.find((p) => p.value === key) ?? PERSONAS[0];

// ───────────── Time: screens work in India time ─────────────

/** "2026-12-16T12:00" typed on screen, as an instant. */
export const fromIstInput = (value: string): Date => new Date(`${value}:00+05:30`);
/** An instant as the value of a date-and-time field. */
export const toIstInput = (instant: Date): string => new Date(instant.getTime() + 330 * 60_000).toISOString().slice(0, 16);
/** The instant an IST calendar date (YYYY-MM-DD) starts. */
export const istDayStart = (date: string): Date => new Date(`${date}T00:00:00+05:30`);
export const istDate = (instant: Date): string => toIstInput(instant).slice(0, 10);

// ───────────── Forms ─────────────

const uuid = z.uuid();
const uuids = z.array(uuid).max(500);
const whole = z.number().int().min(0).max(10_000_000);
const local = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

export const campaignInput = z.object({
  /** Made by the form, so sending it twice creates one campaign. */
  id: uuid,
  name: z.string().trim().min(1).max(80),
  audience: z.enum(audienceKeys),
  placements: z.array(z.string().max(80)).max(100),
  offerIds: uuids,
});

export const offerInput = z
  .object({
    name: z.string().trim().min(1).max(80),
    code: z
      .string()
      .max(30)
      .transform((v) => v.replace(/\s+/g, "").toUpperCase())
      .pipe(z.string().regex(/^[A-Z0-9_-]*$/)),
    campaignId: uuid.nullable(),
    type: z.enum(["FIXED", "PERCENT"]),
    /** Rupees for a fixed reduction, percent for a percentage one; at most two decimals. */
    value: z.number().positive().max(10_000_000).multipleOf(0.01),
    productIds: uuids,
    collectionIds: uuids,
    audience: z.enum(audienceKeys),
    minSpend: whole,
    cap: whole,
    startsAt: local,
    endsAt: local,
    totalLimit: whole,
    perCustomerLimit: whole,
    publish: z.boolean(),
  })
  .refine((o) => o.type !== "PERCENT" || o.value <= 100, { path: ["value"] })
  .refine((o) => fromIstInput(o.endsAt) > fromIstInput(o.startsAt), { path: ["endsAt"] });
export type OfferInput = z.input<typeof offerInput>;

export const adjustInput = z.object({
  requestId: uuid,
  membershipId: uuid,
  op: z.enum(["credit", "debit"]),
  points: z.number().int().min(1).max(1_000_000),
  reason: z.string().trim().min(1).max(300),
  /** The balance on screen, so a debit is not made against an old one. */
  expectedBalance: z.number().int(),
});

const positive = z.number().int().min(1).max(10_000_000);

/** The programme as typed: rupees, points, months and days. */
export const rulesInput = z
  .object({
    goldSpend: positive,
    platinumSpend: positive,
    spendPerPoint: positive,
    pointValue: positive,
    expiryMonths: positive.max(120),
    reminderDays: positive.max(365),
    diwaliDate: z.iso.date(),
    giftCoupon: positive,
  })
  .refine((r) => r.goldSpend < r.platinumSpend, { path: ["platinumSpend"] });
export type RulesInput = z.infer<typeof rulesInput>;

export const RULE_LABELS: Record<keyof RulesInput, string> = {
  goldSpend: "Gold spend in a year (₹)",
  platinumSpend: "Platinum spend in a year (₹)",
  spendPerPoint: "Eligible spend per point (₹)",
  pointValue: "Value of one point (₹)",
  expiryMonths: "Points expire after (months)",
  reminderDays: "Reminder before expiry (days)",
  diwaliDate: "Diwali issue date",
  giftCoupon: "Platinum gift coupon (₹)",
};

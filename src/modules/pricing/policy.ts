import "server-only";
import { cache } from "react";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { DEFAULT_POLICY, type PricingPolicy } from "./quote";

const KEYS = {
  stitchingMinPaise: "pricing.stitchingMinPaise",
  stitchingBps: "pricing.stitchingBps",
  customColourBps: "pricing.customColourBps",
  baseDays: "delivery.baseDays",
  stitchingDays: "delivery.stitchingDays",
  customColourDays: "delivery.customColourDays",
} as const satisfies Record<keyof PricingPolicy, string>;

const whole = z.number().int().min(0);

/** The live policy: each value from its setting, or the default when the setting is missing or invalid. */
export const getPolicy = cache(async (): Promise<PricingPolicy> => {
  const rows = await getDb().setting.findMany({ where: { key: { in: Object.values(KEYS) } }, select: { key: true, value: true } });
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const read = (field: keyof PricingPolicy) => {
    const parsed = whole.safeParse(byKey.get(KEYS[field]));
    return parsed.success ? parsed.data : DEFAULT_POLICY[field];
  };
  return {
    stitchingMinPaise: read("stitchingMinPaise"),
    stitchingBps: read("stitchingBps"),
    customColourBps: read("customColourBps"),
    baseDays: read("baseDays"),
    stitchingDays: read("stitchingDays"),
    customColourDays: read("customColourDays"),
  };
});

/** GST included in every price, in basis points (1800 = 18%). The Finance Manager owns this setting. */
export const DEFAULT_GST_BPS = 1800;

export const getGstBps = cache(async (): Promise<number> => {
  const row = await getDb().setting.findUnique({ where: { key: "tax.gstBps" }, select: { value: true } });
  const parsed = z.number().int().min(0).max(10_000).safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_GST_BPS;
});

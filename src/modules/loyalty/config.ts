import "server-only";
import { cache } from "react";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { DEFAULT_LOYALTY, type LoyaltyConfig } from "./rules";

const KEYS = {
  goldSpendPaise: "loyalty.goldSpendPaise",
  platinumSpendPaise: "loyalty.platinumSpendPaise",
  paisePerPoint: "loyalty.paisePerPoint",
  pointValuePaise: "loyalty.pointValuePaise",
  expiryMonths: "loyalty.expiryMonths",
  reminderDays: "loyalty.expiryReminderDays",
  diwaliDate: "loyalty.diwaliDate",
  giftCouponPaise: "loyalty.giftCouponPaise",
} as const satisfies Record<keyof LoyaltyConfig, string>;

const positive = z.number().int().min(1);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** The live programme settings: each from its setting, or the default while the setting is missing or invalid. Marketing owns them. */
export const getLoyaltyConfig = cache(async (): Promise<LoyaltyConfig> => {
  const rows = await getDb().setting.findMany({ where: { key: { in: Object.values(KEYS) } }, select: { key: true, value: true } });
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const num = (field: Exclude<keyof LoyaltyConfig, "diwaliDate">) => {
    const parsed = positive.safeParse(byKey.get(KEYS[field]));
    return parsed.success ? parsed.data : DEFAULT_LOYALTY[field];
  };
  const diwali = date.safeParse(byKey.get(KEYS.diwaliDate));
  return {
    goldSpendPaise: num("goldSpendPaise"),
    platinumSpendPaise: num("platinumSpendPaise"),
    paisePerPoint: num("paisePerPoint"),
    pointValuePaise: num("pointValuePaise"),
    expiryMonths: num("expiryMonths"),
    reminderDays: num("reminderDays"),
    diwaliDate: diwali.success ? diwali.data : DEFAULT_LOYALTY.diwaliDate,
    giftCouponPaise: num("giftCouponPaise"),
  };
});

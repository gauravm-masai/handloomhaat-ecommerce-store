import "server-only";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { DEFAULT_LOYALTY, type LoyaltyConfig } from "@/modules/loyalty/rules";
import { rulesInput, RULE_LABELS, type RulesInput } from "./rules";

const GRANT = "marketing.loyalty.manage";

/** Setting key, how many stored units make one screen unit, and the config field. */
const STORED: Record<keyof RulesInput, { key: string; scale: number; config: keyof LoyaltyConfig }> = {
  goldSpend: { key: "loyalty.goldSpendPaise", scale: 100, config: "goldSpendPaise" },
  platinumSpend: { key: "loyalty.platinumSpendPaise", scale: 100, config: "platinumSpendPaise" },
  spendPerPoint: { key: "loyalty.paisePerPoint", scale: 100, config: "paisePerPoint" },
  pointValue: { key: "loyalty.pointValuePaise", scale: 100, config: "pointValuePaise" },
  expiryMonths: { key: "loyalty.expiryMonths", scale: 1, config: "expiryMonths" },
  reminderDays: { key: "loyalty.expiryReminderDays", scale: 1, config: "reminderDays" },
  diwaliDate: { key: "loyalty.diwaliDate", scale: 1, config: "diwaliDate" },
  giftCoupon: { key: "loyalty.giftCouponPaise", scale: 100, config: "giftCouponPaise" },
};
const FIELDS = Object.keys(STORED) as (keyof RulesInput)[];

/** Read fresh from the settings table, with the default for any that is missing. */
async function current(db: Pick<ReturnType<typeof getDb>, "setting">): Promise<RulesInput> {
  const rows = await db.setting.findMany({ where: { key: { in: FIELDS.map((f) => STORED[f].key) } }, select: { key: true, value: true } });
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(
    FIELDS.map((f) => {
      const { key, scale, config } = STORED[f];
      const value = byKey.get(key) ?? DEFAULT_LOYALTY[config];
      return [f, typeof value === "number" ? value / scale : String(value)];
    }),
  ) as RulesInput;
}

export async function getRules(actorId: string): Promise<RulesInput> {
  await assertPermission(actorId, GRANT);
  return current(getDb());
}

export type RulesResult = { ok: true } | { ok: false; problem: "rules" | "summary" | "changed" };

/**
 * Saves the programme. Earned points keep their expiry and issued coupons keep
 * their terms, because both are stored on the record itself.
 */
export async function saveRules(actorId: string, raw: unknown, seen: unknown, summary: string): Promise<RulesResult> {
  const parsed = rulesInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "rules" };
  const note = String(summary ?? "").trim().slice(0, 500);
  if (!note) return { ok: false, problem: "summary" };
  return getDb().$transaction(async (tx) => {
    await assertPermission(actorId, GRANT, tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('marketing.rules'))`;
    const before = await current(tx);
    const previous = rulesInput.safeParse(seen);
    if (!previous.success || FIELDS.some((f) => previous.data[f] !== before[f])) return { ok: false, problem: "changed" } as const;
    const changed = FIELDS.filter((f) => parsed.data[f] !== before[f]);
    for (const field of changed) {
      const { key, scale } = STORED[field];
      const typed = parsed.data[field];
      const value = typeof typed === "number" ? typed * scale : typed;
      await tx.setting.upsert({ where: { key }, create: { key, value, updatedById: actorId }, update: { value, updatedById: actorId, revision: { increment: 1 } } });
    }
    await audit(tx, actorId, {
      action: "loyalty.rules",
      target: "settings:loyalty",
      before: Object.fromEntries(changed.map((f) => [RULE_LABELS[f], before[f]])),
      after: { ...Object.fromEntries(changed.map((f) => [RULE_LABELS[f], parsed.data[f]])), summary: note },
    });
    return { ok: true } as const;
  });
}

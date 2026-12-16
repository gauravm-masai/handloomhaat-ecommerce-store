import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { FINANCE_FIELDS, shownValue, storedValue, type FinanceValues } from "./settings-fields";

const GRANT = "settings.financial.change";

/** Each setting as it is stored, or its standard value when it is missing. */
async function stored(db: Prisma.TransactionClient) {
  const rows = await db.setting.findMany({ where: { key: { in: FINANCE_FIELDS.map((f) => f.key) } }, select: { key: true, value: true } });
  const byKey = new Map(rows.map((r) => [r.key, z.number().int().min(0).safeParse(r.value)]));
  return FINANCE_FIELDS.map((f) => {
    const found = byKey.get(f.key);
    return { field: f, value: found?.success ? found.data : f.fallback };
  });
}

const shown = (rows: Awaited<ReturnType<typeof stored>>) => Object.fromEntries(rows.map((r) => [r.field.name, shownValue(r.value)])) as FinanceValues;

export async function getFinanceSettings(actorId: string): Promise<FinanceValues> {
  await assertPermission(actorId, GRANT);
  return shown(await stored(getDb()));
}

export type FinanceSettingsOutcome = { ok: true; changed: number } | { ok: false; problem: "denied" | "changed" } | { ok: false; problem: "invalid"; fields: string[] };

/**
 * Saves what differs from what the person was looking at. If someone else saved
 * in between, nothing is written. Each change is logged with the old and new
 * value. Orders and invoices already made keep the terms saved with them.
 */
export async function saveFinanceSettings(actorId: string, next: unknown, seen: unknown): Promise<FinanceSettingsOutcome> {
  await assertPermission(actorId, GRANT);
  const shape = z.record(z.string(), z.unknown());
  const [wanted, before] = [shape.safeParse(next), shape.safeParse(seen)];
  if (!wanted.success || !before.success) return { ok: false, problem: "invalid", fields: [] };
  return getDb().$transaction(async (tx): Promise<FinanceSettingsOutcome> => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('finance.settings'))`;
    const current = await stored(tx);
    if (current.some((c) => before.data[c.field.name] !== shownValue(c.value))) return { ok: false, problem: "changed" };
    const asked = current.map((c) => ({ ...c, next: storedValue(c.field, wanted.data[c.field.name]) }));
    const invalid = asked.filter((a) => a.next === null).map((a) => a.field.name);
    if (invalid.length > 0) return { ok: false, problem: "invalid", fields: invalid };
    const changed = asked.flatMap((a) => (a.next !== null && a.next !== a.value ? [{ key: a.field.key, from: a.value, to: a.next }] : []));
    for (const { key, to } of changed) {
      await tx.setting.upsert({ where: { key }, create: { key, value: to, updatedById: actorId }, update: { value: to, updatedById: actorId, revision: { increment: 1 } } });
    }
    if (changed.length > 0) {
      await audit(tx, actorId, {
        action: "settings.financial",
        target: "settings:financial",
        before: Object.fromEntries(changed.map((c) => [c.key, c.from])),
        after: Object.fromEntries(changed.map((c) => [c.key, c.to])),
      });
    }
    return { ok: true, changed: changed.length };
  });
}

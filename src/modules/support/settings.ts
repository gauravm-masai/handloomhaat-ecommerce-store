import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { SETTING_FIELDS, type SettingField, type SettingValues } from "./settings-fields";

const GRANT = "settings.operational.change";

const schemaOf = (f: SettingField) => (f.type === "time" ? z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) : z.number().int().min(f.min).max(f.max));

async function stored(db: Prisma.TransactionClient): Promise<SettingValues> {
  const rows = await db.setting.findMany({ where: { key: { in: SETTING_FIELDS.map((f) => f.key) } }, select: { key: true, value: true } });
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  // Each setting as it stands, or its standard value when it is missing.
  return Object.fromEntries(SETTING_FIELDS.map((f) => [f.name, (byKey.get(f.key) as number | string | undefined) ?? f.fallback]));
}

export async function getOperationalSettings(actorId: string): Promise<SettingValues> {
  await assertPermission(actorId, GRANT);
  return stored(getDb());
}

export type SettingsOutcome = { ok: true; changed: number } | { ok: false; problem: "denied" | "changed" } | { ok: false; problem: "invalid"; fields: string[] };

/**
 * Saves what differs from what the person was looking at. If someone else saved
 * in between, nothing is written. Only values that changed are validated, written
 * and logged with their old and new values. Orders already placed carry their own
 * terms, so none of them moves.
 */
export async function saveOperationalSettings(actorId: string, next: unknown, seen: unknown): Promise<SettingsOutcome> {
  await assertPermission(actorId, GRANT);
  const shape = z.record(z.string(), z.union([z.number(), z.string()]));
  const [wanted, before] = [shape.safeParse(next), shape.safeParse(seen)];
  if (!wanted.success || !before.success) return { ok: false, problem: "invalid", fields: [] };
  return getDb().$transaction(async (tx): Promise<SettingsOutcome> => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('support.settings'))`;
    const current = await stored(tx);
    if (SETTING_FIELDS.some((f) => before.data[f.name] !== current[f.name])) return { ok: false, problem: "changed" };
    const changed = SETTING_FIELDS.filter((f) => wanted.data[f.name] !== undefined && wanted.data[f.name] !== current[f.name]);
    const invalid = changed.filter((f) => !schemaOf(f).safeParse(wanted.data[f.name]).success).map((f) => f.name);
    if (invalid.length > 0) return { ok: false, problem: "invalid", fields: invalid };
    for (const { name, key } of changed) {
      const value = wanted.data[name];
      await tx.setting.upsert({ where: { key }, create: { key, value, updatedById: actorId }, update: { value, updatedById: actorId, revision: { increment: 1 } } });
    }
    if (changed.length > 0) {
      await audit(tx, actorId, {
        action: "settings.operational",
        target: "settings:operational",
        before: Object.fromEntries(changed.map((f) => [f.key, current[f.name]])),
        after: Object.fromEntries(changed.map((f) => [f.key, wanted.data[f.name]])),
      });
    }
    return { ok: true, changed: changed.length };
  });
}

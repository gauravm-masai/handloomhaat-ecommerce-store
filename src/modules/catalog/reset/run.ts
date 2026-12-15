// Assess, back up and empty the development catalogue. Uses plain SQL on
// purpose: the reset runs before the new migration, when the database still
// has the old table shapes, so it must not depend on the generated client's
// idea of those tables.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { UserError } from "../import/errors";
import { planDeletes, readEdges, type DeletePlan } from "./graph";

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;

export type Assessment = {
  plan: DeletePlan;
  /** Rows in each table the reset would empty, in delete order. */
  counts: { table: string; rows: number }[];
  /** Rows in tables whose link would be set to null. */
  nulled: { table: string; column: string; rows: number }[];
  /** CHECK rules that need those links to be filled in. Dropped for the reset, put back after relinking. */
  checks: { table: string; name: string; def: string }[];
  /** Protected tables whose link is cleared first and restored afterwards. */
  detached: { table: string; column: string; rows: number }[];
};

export async function assess(db: PrismaClient): Promise<Assessment> {
  const plan = planDeletes(await readEdges(db));
  const counts: Assessment["counts"] = [];
  for (const table of plan.order) {
    const [row] = await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM ${q(table)}`);
    counts.push({ table, rows: Number(row?.n ?? 0) });
  }
  const nulled: Assessment["nulled"] = [];
  for (const link of plan.nulled) {
    const [row] = await db.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*) AS n FROM ${q(link.table)} WHERE ${q(link.column)} IS NOT NULL`,
    );
    nulled.push({ table: link.table, column: link.column, rows: Number(row?.n ?? 0) });
  }
  const detached: Assessment["detached"] = [];
  for (const link of plan.detach) {
    const [row] = await db.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*) AS n FROM ${q(link.table)} WHERE ${q(link.column)} IS NOT NULL`,
    );
    detached.push({ table: link.table, column: link.column, rows: Number(row?.n ?? 0) });
  }
  const checks: Assessment["checks"] = [];
  for (const link of [...plan.nulled, ...plan.detach]) {
    const found = await db.$queryRawUnsafe<{ name: string; def: string }[]>(
      `SELECT conname AS name, pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE conrelid = 'public.${link.table}'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%${link.column}%'`,
    );
    for (const c of found) if (!checks.some((x) => x.table === link.table && x.name === c.name)) checks.push({ table: link.table, ...c });
  }
  return { plan, counts, nulled, detached, checks };
}

/** Business identifiers of everything that points at the catalogue and survives the reset. */
export type Snapshot = {
  takenAt: string;
  heroSlides: { code: string; productCode: string | null; weaverCode: string | null }[];
  staffWeaverLinks: { staffUserId: string; weaverCode: string }[];
  offerProducts: { offerId: string; productCode: string }[];
  offerCollections: { offerId: string; collectionSlug: string }[];
  /** Rules dropped during the reset; restored by the relink step. */
  checks: Assessment["checks"];
  /** Every row of every emptied table, for inspection and manual restore. */
  backup: Record<string, unknown[]>;
};

async function rows<T>(db: PrismaClient, sql: string): Promise<T[]> {
  return db.$queryRawUnsafe<T[]>(sql);
}

export async function takeSnapshot(db: PrismaClient, assessment: Assessment): Promise<Snapshot> {
  const has = async (table: string) => assessment.plan.order.includes(table) || (await tableExists(db, table));
  const heroSlides = (await has("hero_slide"))
    ? await rows<{ code: string; productCode: string | null; weaverCode: string | null }>(
        db,
        `SELECT h.code, p.code AS "productCode", w.code AS "weaverCode"
         FROM hero_slide h LEFT JOIN product p ON p.id = h.product_id LEFT JOIN weaver w ON w.id = h.weaver_id`,
      )
    : [];
  const staffWeaverLinks = (await tableExists(db, "staff_user"))
    ? await rows<{ staffUserId: string; weaverCode: string }>(
        db,
        `SELECT s.id::text AS "staffUserId", w.code AS "weaverCode" FROM staff_user s JOIN weaver w ON w.id = s.weaver_id`,
      )
    : [];
  const offerProducts = (await tableExists(db, "offer_product"))
    ? await rows<{ offerId: string; productCode: string }>(
        db,
        `SELECT o.offer_id::text AS "offerId", p.code AS "productCode" FROM offer_product o JOIN product p ON p.id = o.product_id`,
      )
    : [];
  const offerCollections = (await tableExists(db, "offer_collection"))
    ? await rows<{ offerId: string; collectionSlug: string }>(
        db,
        `SELECT o.offer_id::text AS "offerId", c.slug AS "collectionSlug" FROM offer_collection o JOIN collection c ON c.id = o.collection_id`,
      )
    : [];

  const backup: Snapshot["backup"] = {};
  for (const { table } of assessment.counts) {
    backup[table] = (await rows<{ j: unknown }>(db, `SELECT to_jsonb(t) AS j FROM ${q(table)} t`)).map((r) => r.j);
  }
  return { takenAt: new Date().toISOString(), checks: assessment.checks, heroSlides, staffWeaverLinks, offerProducts, offerCollections, backup };
}

async function tableExists(db: PrismaClient, table: string): Promise<boolean> {
  const [row] = await db.$queryRawUnsafe<{ ok: boolean }[]>(`SELECT to_regclass('public.${table}') IS NOT NULL AS ok`);
  return row?.ok ?? false;
}

/** Writes the snapshot next to the catalogue files (git-ignored). Returns the file path. */
export async function saveSnapshot(snapshot: Snapshot, folder = "data/backups"): Promise<string> {
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, `catalogue-snapshot-${snapshot.takenAt.replace(/[:.]/g, "-")}.json`);
  await writeFile(file, JSON.stringify(snapshot, null, 2), { flag: "wx" });
  return file;
}

export type ResetResult = { deleted: { table: string; rows: number }[] };

/** Empties the planned tables in one transaction. All or nothing. */
export async function executeReset(db: PrismaClient, assessment: Assessment): Promise<ResetResult> {
  const deleted: ResetResult["deleted"] = [];
  await db.$transaction(
    async (tx) => {
      for (const c of assessment.checks) {
        await tx.$executeRawUnsafe(`ALTER TABLE ${q(c.table)} DROP CONSTRAINT ${q(c.name)}`);
      }
      for (const link of assessment.plan.detach) {
        await tx.$executeRawUnsafe(`UPDATE ${q(link.table)} SET ${q(link.column)} = NULL WHERE ${q(link.column)} IS NOT NULL`);
      }
      for (const self of assessment.plan.selfRefs) {
        await tx.$executeRawUnsafe(`UPDATE ${q(self.table)} SET ${q(self.column)} = NULL`);
      }
      for (const table of assessment.plan.order) {
        const count = await tx.$executeRawUnsafe(`DELETE FROM ${q(table)}`);
        deleted.push({ table, rows: count });
      }
    },
    { timeout: 120_000, maxWait: 15_000 },
  );
  return { deleted };
}

export function requireSnapshotFile(file: string | undefined): string {
  if (!file) throw new UserError("give --snapshot <file> (the file the reset wrote)");
  return file;
}

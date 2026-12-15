// Works out, from the live database's own foreign keys, which tables hold data
// that depends on the catalogue. Nothing is guessed: if a table the reset does
// not expect turns up, the reset stops instead of deleting it.

import type { PrismaClient } from "@/generated/prisma/client";
import { UserError } from "../import/errors";

export type Edge = {
  child: string;
  parent: string;
  column: string;
  /** a = no action, r = restrict, c = cascade, n = set null, d = set default */
  action: string;
  /** The column cannot hold null. */
  required: boolean;
};

/** Where the reset starts: the catalogue and the things that point at products, variants or weavers. */
export const ROOT_TABLES = [
  "product",
  "variant",
  "product_image",
  "weaver",
  "portfolio_item",
  "category",
  "collection",
  "collection_product",
  // Orders are dummy data in development and point at variants and weavers.
  "orders",
];

/** Never emptied by the reset, whatever the foreign keys say. */
export const PROTECTED_TABLES = new Set([
  "customer", "customer_session", "customer_account", "customer_verification", "address", "measurement_profile",
  "staff_user", "staff_session", "staff_account", "staff_verification", "role", "permission", "role_permission", "staff_role",
  "setting", "audit_log", "mail_message",
  "media_asset", "taxonomy_term", "hero_slide", "ui_string", "nav_item", "home_section", "content_page", "placement",
  "campaign", "offer", "newsletter_subscriber", "membership", "_prisma_migrations",
]);

export async function readEdges(db: PrismaClient): Promise<Edge[]> {
  const rows = await db.$queryRawUnsafe<{ child: string; parent: string; col: string; action: string; required: boolean }[]>(`
    SELECT c.conrelid::regclass::text AS child,
           c.confrelid::regclass::text AS parent,
           a.attname AS col,
           a.attnotnull AS required,
           c.confdeltype::text AS action
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
  `);
  const clean = (name: string) => name.replace(/^"|"$/g, "").replace(/^public\./, "");
  return rows.map((r) => ({ child: clean(r.child), parent: clean(r.parent), column: r.col, action: r.action, required: r.required }));
}

export type DeletePlan = {
  /** Children first. */
  order: string[];
  /** Tables whose foreign key to a deleted table will be set to null (rows stay). */
  nulled: { table: string; column: string; parent: string }[];
  /**
   * Protected tables that block a delete (a restrict key) and have an optional
   * column: the link is cleared first, saved in the snapshot, and restored later.
   */
  detach: { table: string; column: string; parent: string }[];
  /** Tables with a self-reference, cleared before deleting. */
  selfRefs: { table: string; column: string }[];
};

/**
 * The tables to empty: the roots and everything that depends on them through
 * a restrict or cascade key, children first. Set-null keys are reported, not
 * followed. Stops if a protected table, or a cycle, is reached.
 */
export function planDeletes(edges: Edge[]): DeletePlan {
  const set = new Set(ROOT_TABLES);
  const detach: DeletePlan["detach"] = [];
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of edges) {
      if (e.action === "n" || e.action === "d") continue;
      if (set.has(e.parent) && !set.has(e.child) && e.child !== e.parent) {
        if (PROTECTED_TABLES.has(e.child) && (e.action === "r" || e.action === "a") && !e.required) {
          if (!detach.some((d) => d.table === e.child && d.column === e.column)) {
            detach.push({ table: e.child, column: e.column, parent: e.parent });
          }
          continue;
        }
        set.add(e.child);
        grew = true;
      }
    }
  }
  const protectedHit = [...set].filter((t) => PROTECTED_TABLES.has(t));
  if (protectedHit.length) {
    throw new UserError(
      `refused: the catalogue is referenced by protected data (${protectedHit.join(", ")}). Review the schema before resetting.`,
    );
  }

  const selfRefs = edges.filter((e) => e.child === e.parent && set.has(e.child)).map((e) => ({ table: e.child, column: e.column }));
  // Children first: a table can go once every table that points at it has gone.
  const remaining = new Set(set);
  const order: string[] = [];
  while (remaining.size) {
    const next = [...remaining].find((t) =>
      edges.every((e) => !(e.parent === t && e.child !== t && remaining.has(e.child) && e.action !== "n" && e.action !== "d")),
    );
    if (!next) throw new UserError(`refused: a circular reference between ${[...remaining].join(", ")} needs manual review`);
    order.push(next);
    remaining.delete(next);
  }

  const nulled = edges
    .filter((e) => (e.action === "n" || e.action === "d") && set.has(e.parent) && !set.has(e.child))
    .map((e) => ({ table: e.child, column: e.column, parent: e.parent }));
  return { order, nulled, detach, selfRefs };
}

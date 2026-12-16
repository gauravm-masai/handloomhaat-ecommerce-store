// Maker profiles for the Artisan & Weaver Manager. Every function takes the actor from
// the server's session and checks the permission itself. No login email, earning or job
// is ever read here.
import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { slugify } from "@/modules/catalog/import/slug";
import { freeSlug } from "@/modules/catalog/staff/taxonomy-rules";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { loginState, MAKER_PAGE_SIZE, makerQuerySchema, newMakerSchema, type LoginState, type MakerField, type MakerQuery } from "./rules";

const MANAGE = "artisan.profile.manage";

export type MakerRow = {
  id: string;
  code: string;
  slug: string;
  name: string;
  location: string;
  state: string;
  specialities: string[];
  story: string;
  image: Picture | null;
  /** Every linked product, whatever its status. */
  products: number;
  login: LoginState;
};
export type MakerDirectory = { rows: MakerRow[]; total: number; page: number; pages: number; query: MakerQuery; states: string[] };

const rowSelect = {
  id: true,
  code: true,
  slug: true,
  name: true,
  location: true,
  state: true,
  specialities: true,
  story: true,
  login: { select: { status: true } },
  portfolioItems: { orderBy: { position: "asc" }, take: 1, select: { baseKey: true, kinds: true, altText: true } },
  _count: { select: { products: true } },
} satisfies Prisma.WeaverSelect;

const toRow = ({ login, portfolioItems, _count, ...maker }: Prisma.WeaverGetPayload<{ select: typeof rowSelect }>): MakerRow => ({
  ...maker,
  image: toPicture(portfolioItems[0], "cart"),
  products: _count.products,
  login: loginState(login),
});

export async function listMakers(actorId: string, raw: unknown): Promise<MakerDirectory> {
  await assertPermission(actorId, MANAGE);
  const query = makerQuerySchema.parse(raw ?? {});
  const db = getDb();
  const where: Prisma.WeaverWhereInput = {};
  if (query.state) where.state = query.state;
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" } as const;
    // Prisma cannot match part of a word inside a list, so crafts are searched here.
    const byCraft = await db.$queryRaw<{ id: string }[]>`
      SELECT id::text AS id FROM weaver
      WHERE EXISTS (SELECT 1 FROM unnest(specialities) AS s WHERE position(lower(${query.q}) in lower(s)) > 0)`;
    where.OR = [{ name: contains }, { code: contains }, { state: contains }, { location: contains }, { id: { in: byCraft.map((r) => r.id) } }];
  }
  const [total, states] = await Promise.all([
    db.weaver.count({ where }),
    db.weaver.findMany({ distinct: ["state"], select: { state: true }, orderBy: { state: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / MAKER_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const found = await db.weaver.findMany({
    where,
    select: rowSelect,
    orderBy: [{ name: query.sort }, { code: "asc" }],
    skip: (page - 1) * MAKER_PAGE_SIZE,
    take: MAKER_PAGE_SIZE,
  });
  return { rows: found.map(toRow), total, page, pages, query: { ...query, page }, states: states.map((s) => s.state) };
}

export async function getMaker(actorId: string, makerId: string): Promise<MakerRow | null> {
  await assertPermission(actorId, MANAGE);
  if (!z.uuid().safeParse(makerId).success) return null;
  const found = await getDb().weaver.findUnique({ where: { id: makerId }, select: rowSelect });
  return found ? toRow(found) : null;
}

export type CreateMakerResult = { ok: true; id: string } | { ok: false; problem: MakerField | "invalid" };

/** A profile needs no email, password or invitation. Two makers may share a name. */
export async function createMaker(actorId: string, raw: unknown): Promise<CreateMakerResult> {
  await assertPermission(actorId, MANAGE);
  const parsed = newMakerSchema.safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { ok: false, problem: !field || field === "id" ? "invalid" : (field as MakerField) };
  }
  const { id, ...fields } = parsed.data;

  return getDb().$transaction(
    async (tx): Promise<CreateMakerResult> => {
      await assertPermission(actorId, MANAGE, tx);
      // One at a time, so two makers cannot take one page address.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('artisans.create'))`;
      if (await tx.weaver.findUnique({ where: { id }, select: { id: true } })) return { ok: true, id };
      // Not the catalogue files' numbering, so a later import cannot overwrite this maker.
      const code = `WV-NEW-${randomBytes(3).toString("hex").toUpperCase()}`;
      const base = slugify(fields.name);
      const taken = await tx.weaver.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
      const slug = freeSlug(base, new Set(taken.map((w) => w.slug)));
      await tx.weaver.create({ data: { id, code, slug, ...fields } });
      await audit(tx, actorId, { action: "artisan.create", target: `weaver:${id}`, after: { code } });
      return { ok: true, id };
    },
    { timeout: 30_000 },
  );
}

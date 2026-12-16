// One maker's profile and portfolio, edited by the Artisan & Weaver Manager or by the
// artisan it belongs to. Every function works out the actor's scope from the database:
// a maker id sent by the browser is never proof of ownership.
import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AccessDenied, audit } from "@/modules/access/guard";
import { pictureFields, syncVariations } from "@/modules/catalog/import/write";
import { MAX_UPLOAD_BYTES, MIN_UPLOAD_HEIGHT, MIN_UPLOAD_WIDTH } from "@/modules/catalog/staff/editor-rules";
import { ImageRejected, prepareFromMaster, storePrepared } from "@/modules/media/image-service";
import { createSupabaseStorage, type MediaStorage } from "@/modules/media/storage";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { PORTFOLIO_LIMIT, profileSchema, TEXT_FIELDS, type TextField } from "./profile-rules";

export type Photo = { id: string; altText: string; caption: string; picture: Picture | null };
export type Profile = {
  id: string;
  code: string;
  slug: string;
  name: string;
  location: string;
  state: string;
  specialities: string;
  story: string;
  version: number;
  photos: Photo[];
  /** Read only here. No price, customer, job or earning. */
  products: { id: string; code: string; name: string; slug: string; published: boolean; onStore: boolean }[];
};

type Db = Prisma.TransactionClient;

/** The manager may edit any maker; an artisan only the one their own login is linked to. */
async function assertMayEdit(db: Db, actorId: string, weaverId: string): Promise<"manager" | "artisan"> {
  const user = await db.staffUser.findFirst({
    where: { id: actorId, kind: "HUMAN", status: "ACTIVE" },
    select: { weaverId: true, roles: { where: { role: { retiredAt: null } }, select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } } } },
  });
  const held = new Set(user?.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code)));
  if (held.has("artisan.profile.manage")) return "manager";
  if (held.has("artisan.own.edit") && user?.weaverId === weaverId) return "artisan";
  throw new AccessDenied();
}

/** The maker linked to the signed-in artisan, or null when the login has none. */
export async function getOwnMakerId(actorId: string): Promise<string | null> {
  const user = await getDb().staffUser.findFirst({
    where: {
      id: actorId,
      kind: "HUMAN",
      status: "ACTIVE",
      roles: { some: { role: { retiredAt: null, permissions: { some: { permission: { code: "artisan.own.edit" } } } } } },
    },
    select: { weaverId: true },
  });
  if (!user) throw new AccessDenied();
  return user.weaverId;
}

const photoSelect = { id: true, altText: true, caption: true, baseKey: true, kinds: true } satisfies Prisma.PortfolioItemSelect;
const toPhoto = (i: Prisma.PortfolioItemGetPayload<{ select: typeof photoSelect }>): Photo => ({
  id: i.id,
  altText: i.altText,
  caption: i.caption ?? "",
  picture: toPicture(i, "recent"),
});
const inOrder = [{ position: "asc" }, { id: "asc" }] satisfies Prisma.PortfolioItemOrderByWithRelationInput[];

export async function getProfile(actorId: string, weaverId: string): Promise<Profile | null> {
  if (!z.uuid().safeParse(weaverId).success) return null;
  const db = getDb();
  await assertMayEdit(db, actorId, weaverId);
  const found = await db.weaver.findUnique({
    where: { id: weaverId },
    select: {
      id: true,
      code: true,
      slug: true,
      name: true,
      location: true,
      state: true,
      specialities: true,
      story: true,
      version: true,
      portfolioItems: { orderBy: inOrder, select: photoSelect },
      products: { orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, code: true, name: true, slug: true, status: true, memberOnly: true } },
    },
  });
  if (!found) return null;
  const { portfolioItems, products, specialities, ...maker } = found;
  return {
    ...maker,
    specialities: specialities.join(", "),
    photos: portfolioItems.map(toPhoto),
    products: products.map(({ status, memberOnly, ...p }) => ({ ...p, published: status === "PUBLISHED", onStore: status === "PUBLISHED" && !memberOnly })),
  };
}

const lock = (tx: Db, weaverId: string) => tx.$queryRaw`SELECT id FROM weaver WHERE id = ${weaverId}::uuid FOR UPDATE`;

export type SaveProfileProblem = TextField | "photos" | "invalid" | "missing" | "conflict";
export type SaveProfileResult = { ok: true; profile: Profile } | { ok: false; problem: SaveProfileProblem };

/** Saves the text and the portfolio together, only if nobody has saved since `version`. */
export async function saveProfile(actorId: string, weaverId: string, version: number, raw: unknown): Promise<SaveProfileResult> {
  if (!z.uuid().safeParse(weaverId).success) return { ok: false, problem: "missing" };
  await assertMayEdit(getDb(), actorId, weaverId);
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const problem = field === "removed" || !field ? "invalid" : (field as TextField | "photos");
    return { ok: false, problem };
  }
  const { photos, removed, ...fields } = parsed.data;

  const outcome = await getDb().$transaction(
    async (tx): Promise<SaveProfileProblem | null> => {
      const as = await assertMayEdit(tx, actorId, weaverId);
      await lock(tx, weaverId);
      const now = await tx.weaver.findUnique({
        where: { id: weaverId },
        select: { name: true, location: true, state: true, specialities: true, story: true, version: true, portfolioItems: { orderBy: inOrder, select: { id: true, altText: true, caption: true } } },
      });
      if (!now) return "missing";
      if (now.version !== version) return "conflict";

      const changed = TEXT_FIELDS.filter((f) => JSON.stringify(now[f]) !== JSON.stringify(fields[f]));
      const current = new Map(now.portfolioItems.map((p) => [p.id, p]));
      const gone = removed.filter((id) => current.has(id));
      const listed = photos.filter((p) => current.has(p.id) && !gone.includes(p.id));
      const unlisted = now.portfolioItems.filter((p) => !gone.includes(p.id) && !listed.some((l) => l.id === p.id));
      const order = [...listed, ...unlisted].map((p) => p.id);
      const captioned = listed.filter((p) => current.get(p.id)!.altText !== p.altText || (current.get(p.id)!.caption ?? "") !== p.caption);
      const reordered = order.join() !== now.portfolioItems.map((p) => p.id).filter((id) => !gone.includes(id)).join();
      if (!changed.length && !gone.length && !captioned.length && !reordered) return null;

      // The stored files stay: an earlier address or another record may still show them.
      if (gone.length) await tx.portfolioItem.deleteMany({ where: { weaverId, id: { in: gone } } });
      for (const [position, id] of order.entries()) {
        const words = captioned.find((p) => p.id === id);
        await tx.portfolioItem.update({ where: { id }, data: { position, ...(words ? { altText: words.altText, caption: words.caption || null } : {}) } });
      }
      await tx.weaver.update({ where: { id: weaverId }, data: { ...fields, version: version + 1 } });
      // Public profile words only; who made the change is the audit row's actor.
      await audit(tx, actorId, {
        action: "artisan.profile.update",
        target: `weaver:${weaverId}`,
        before: Object.fromEntries(changed.map((f) => [f, now[f]])),
        after: {
          editedAs: as,
          ...Object.fromEntries(changed.map((f) => [f, fields[f]])),
          photos: { removed: gone, reworded: captioned.map((p) => p.id), reordered },
        },
      });
      return null;
    },
    { timeout: 60_000 },
  );
  if (outcome) return { ok: false, problem: outcome };
  return { ok: true, profile: (await getProfile(actorId, weaverId))! };
}

export type PhotoResult =
  | { ok: true; photo: Photo; version: number }
  | { ok: false; problem: "conflict" | "duplicate" | "missing" | "full" }
  | { ok: false; problem: "image"; message: string };

export async function addPortfolioPhoto(actorId: string, weaverId: string, version: number, bytes: Buffer, storage: () => MediaStorage = createSupabaseStorage): Promise<PhotoResult> {
  if (!z.uuid().safeParse(weaverId).success) return { ok: false, problem: "missing" };
  const db = getDb();
  await assertMayEdit(db, actorId, weaverId);
  const maker = await db.weaver.findUnique({ where: { id: weaverId }, select: { code: true, name: true, version: true } });
  if (!maker) return { ok: false, problem: "missing" };
  if (maker.version !== version) return { ok: false, problem: "conflict" };
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, problem: "image", message: "The photo must be 4 MB or smaller." };

  // The type is read from the bytes, never from the file's name.
  const extension = bytes[0] === 0xff ? "jpg" : bytes[0] === 0x89 ? "png" : "webp";
  let prepared;
  try {
    prepared = await prepareFromMaster({ owner: "weavers", ownerCode: maker.code, fileName: `${maker.code}-${randomBytes(4).toString("hex")}.${extension}`, bytes });
  } catch (error) {
    if (error instanceof ImageRejected) return { ok: false, problem: "image", message: "Use a JPEG, PNG or WebP photo." };
    throw error;
  }
  const { width, height } = prepared.master;
  if (width < MIN_UPLOAD_WIDTH || height < MIN_UPLOAD_HEIGHT) {
    return { ok: false, problem: "image", message: `The photo is ${width}×${height} pixels. It must be at least ${MIN_UPLOAD_WIDTH}×${MIN_UPLOAD_HEIGHT}.` };
  }
  if (await db.portfolioItem.findFirst({ where: { weaverId, sourceChecksum: prepared.master.checksum }, select: { id: true } })) return { ok: false, problem: "duplicate" };
  // Storage first and outside the lock: a failed upload leaves no row behind.
  await storePrepared(storage(), prepared);

  return db.$transaction(
    async (tx): Promise<PhotoResult> => {
      await assertMayEdit(tx, actorId, weaverId);
      await lock(tx, weaverId);
      const now = await tx.weaver.findUnique({ where: { id: weaverId }, select: { version: true } });
      if (now?.version !== version) return { ok: false, problem: "conflict" };
      const last = await tx.portfolioItem.aggregate({ where: { weaverId }, _max: { position: true }, _count: true });
      if (last._count >= PORTFOLIO_LIMIT) return { ok: false, problem: "full" };
      const item = await tx.portfolioItem.create({
        data: {
          weaverId,
          identifier: prepared.identifier,
          position: (last._max.position ?? -1) + 1,
          altText: `${maker.name}, portfolio photo ${last._count + 1}`,
          sourceWidth: width,
          sourceHeight: height,
          ...pictureFields(prepared),
        },
        select: photoSelect,
      });
      await syncVariations(tx, { portfolioItemId: item.id }, prepared);
      await tx.weaver.update({ where: { id: weaverId }, data: { version: version + 1 } });
      await audit(tx, actorId, { action: "artisan.portfolio.add", target: `weaver:${weaverId}`, after: { photoId: item.id } });
      return { ok: true, photo: toPhoto(item), version: version + 1 };
    },
    { timeout: 60_000 },
  );
}

// Which maker each product is credited to. Changing it moves the credit everywhere the
// product is read from now on; orders keep their own copies and are never touched.
import "server-only";
import { z } from "zod";
import type { Prisma, ProductStatus } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { coverFirst } from "@/modules/catalog/cover";
import { PASSPORT_SELECT, passportOf, type Passport } from "@/modules/catalog/passport";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { LINK_PAGE_SIZE, linkQuerySchema, type LinkQuery } from "./link-rules";

const LINK = "artisan.product.link";

export type LinkRow = {
  id: string;
  code: string;
  name: string;
  slug: string;
  status: ProductStatus;
  /** Only a published, public piece has a page a guest can open. */
  onStore: boolean;
  weave: string | null;
  state: string | null;
  cover: Picture | null;
  version: number;
  maker: { id: string; name: string; code: string } | null;
  passport: Passport;
  /** Homepage slides that show this piece and its maker. */
  slides: number;
};
export type LinkDirectory = { rows: LinkRow[]; total: number; page: number; pages: number; query: LinkQuery };
export type MakerChoice = { id: string; code: string; name: string; location: string; state: string };

export async function listProductLinks(actorId: string, raw: unknown): Promise<LinkDirectory> {
  await assertPermission(actorId, LINK);
  const query = linkQuerySchema.parse(raw ?? {});
  const db = getDb();
  const where: Prisma.ProductWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.link) where.weaverId = query.link === "linked" ? { not: null } : null;
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" } as const;
    where.OR = [{ name: contains }, { code: contains }, { weaver: { is: { OR: [{ name: contains }, { code: contains }] } } }];
  }
  const total = await db.product.count({ where });
  const pages = Math.max(1, Math.ceil(total / LINK_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const found = await db.product.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * LINK_PAGE_SIZE,
    take: LINK_PAGE_SIZE,
    select: {
      ...PASSPORT_SELECT,
      id: true,
      name: true,
      slug: true,
      status: true,
      memberOnly: true,
      version: true,
      weaver: { select: { id: true, name: true, code: true } },
      images: { orderBy: [...coverFirst, { id: "asc" }], take: 1, select: { baseKey: true, kinds: true, altText: true } },
      heroSlides: { select: { weaverId: true } },
    },
  });
  const rows = found.map(
    (p): LinkRow => ({
      id: p.id,
      code: p.code,
      name: p.name,
      slug: p.slug,
      status: p.status,
      onStore: p.status === "PUBLISHED" && !p.memberOnly,
      weave: p.weave,
      state: p.state,
      cover: toPicture(p.images[0], "cart"),
      version: p.version,
      maker: p.weaver,
      passport: passportOf(p, p.weaver?.name ?? null),
      slides: p.heroSlides.filter((s) => s.weaverId !== null).length,
    }),
  );
  return { rows, total, page, pages, query: { ...query, page } };
}

export async function listMakerChoices(actorId: string): Promise<MakerChoice[]> {
  await assertPermission(actorId, LINK);
  return getDb().weaver.findMany({ select: { id: true, code: true, name: true, location: true, state: true }, orderBy: [{ name: "asc" }, { code: "asc" }] });
}

export type LinkProductResult = { ok: true } | { ok: false; problem: "missing" | "maker" | "conflict" };

/**
 * Credit a product to an existing maker, only if the product has not changed since
 * the manager reviewed it. A credit is corrected, never removed: publishing needs one.
 */
export async function setProductMaker(actorId: string, productId: string, version: number, makerId: string): Promise<LinkProductResult> {
  if (!z.uuid().safeParse(productId).success) return { ok: false, problem: "missing" };
  if (!z.uuid().safeParse(makerId).success) return { ok: false, problem: "maker" };
  return getDb().$transaction(
    async (tx): Promise<LinkProductResult> => {
      await assertPermission(actorId, LINK, tx);
      await tx.$queryRaw`SELECT id FROM product WHERE id = ${productId}::uuid FOR UPDATE`;
      const product = await tx.product.findUnique({ where: { id: productId }, select: { weaverId: true, version: true } });
      if (!product) return { ok: false, problem: "missing" };
      if (!(await tx.weaver.findUnique({ where: { id: makerId }, select: { id: true } }))) return { ok: false, problem: "maker" };
      // Sent twice, or two managers choosing the same maker: nothing left to do.
      if (product.weaverId === makerId) return { ok: true };
      if (product.version !== version) return { ok: false, problem: "conflict" };

      // The new version also stops a catalogue editor saving over what they have not seen.
      await tx.product.update({ where: { id: productId }, data: { weaverId: makerId, version: version + 1 } });
      // A homepage slide keeps its own maker beside the product, so its links move too.
      const slides = await tx.heroSlide.updateMany({ where: { productId, weaverId: { not: null } }, data: { weaverId: makerId, version: { increment: 1 } } });
      await audit(tx, actorId, {
        action: "artisan.product.link",
        target: `product:${productId}`,
        before: { weaverId: product.weaverId },
        after: { weaverId: makerId, slidesMoved: slides.count },
      });
      return { ok: true };
    },
    { timeout: 30_000 },
  );
}

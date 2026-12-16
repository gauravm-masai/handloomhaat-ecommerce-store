// Publishing and withdrawing (PRD-03 J08). Every storefront list, page, bag and
// checkout reads the status, so changing it here is what shows or hides a product.
// Orders keep their own copies and are never touched.
import "server-only";
import { z } from "zod";
import type { ProductStatus } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { ensureTerms } from "../terms";
import { publishBlockers } from "./editor-rules";

export type PublishResult =
  | { ok: true; status: ProductStatus; version: number }
  | { ok: false; problem: "missing" | "conflict" | "state" | "blocked"; missing?: string[] };

export async function setPublished(actorId: string, productId: string, version: number, publish: boolean): Promise<PublishResult> {
  if (!z.uuid().safeParse(productId).success) return { ok: false, problem: "missing" };
  return getDb().$transaction(
    async (tx): Promise<PublishResult> => {
      await assertPermission(actorId, "catalog.publish", tx);
      await tx.$queryRaw`SELECT id FROM product WHERE id = ${productId}::uuid FOR UPDATE`;
      const p = await tx.product.findUnique({
        where: { id: productId },
        include: { _count: { select: { images: true } }, variants: { where: { active: true }, select: { pricePaise: true } } },
      });
      if (!p) return { ok: false, problem: "missing" };
      if (p.version !== version) return { ok: false, problem: "conflict" };
      // Publish only what is not live, withdraw only what is.
      if (publish === (p.status === "PUBLISHED")) return { ok: false, problem: "state" };

      if (publish) {
        // Read again here: the screen may be older than the maker link or a SKU.
        const blockers = publishBlockers({ ...p, photos: p._count.images, hasPricedSku: p.variants.some((v) => v.pricePaise > 0n) });
        if (blockers.length) return { ok: false, problem: "blocked", missing: blockers.map((b) => b.label) };
      }

      const status: ProductStatus = publish ? "PUBLISHED" : "UNPUBLISHED";
      // The first publication date stays, so republishing does not make an old piece a new arrival.
      await tx.product.update({ where: { id: productId }, data: { status, publishedAt: publish ? (p.publishedAt ?? new Date()) : p.publishedAt, version: version + 1 } });
      await ensureTerms(tx, productId);
      await audit(tx, actorId, { action: publish ? "product.publish" : "product.withdraw", target: `product:${productId}`, before: { status: p.status }, after: { status } });
      return { ok: true, status, version: version + 1 };
    },
    { timeout: 30_000 },
  );
}

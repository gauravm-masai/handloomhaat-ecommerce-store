import type { PrismaClient } from "@/generated/prisma/client";
import { publicProducts } from "@/modules/catalog/visibility";
import type { ImageSource } from "./folder-images";
import sharp from "sharp";
import { planHeroes, type HeroRejection, type HeroTemplates } from "./heroes";
import type { CsvRow } from "@/modules/catalog/import/csv";

// Only the upload is needed: hero pictures go in the public bucket.
export interface HeroStorage {
  upload(key: string, bytes: Buffer, contentType: string): Promise<void>;
}

export type HeroReport = { created: number; unchanged: number; rejections: HeroRejection[] };

export async function importHeroes(
  db: PrismaClient,
  storage: HeroStorage | null, // null: a dry run
  images: ImageSource,
  rows: CsvRow[],
  templates: HeroTemplates,
): Promise<HeroReport> {
  const products = await db.product.findMany({
    where: publicProducts,
    select: { code: true, weave: true, weaver: { select: { code: true } } },
  });
  const weavers = await db.weaver.findMany({ select: { code: true } });
  const plan = planHeroes(
    rows,
    {
      products: new Map(products.map((p) => [p.code, { weaverCode: p.weaver?.code ?? null, weave: p.weave }])),
      weavers: new Set(weavers.map((w) => w.code)),
    },
    templates,
  );

  const rejections = [...plan.rejections];
  let created = 0;
  let unchanged = 0;

  for (const slide of plan.slides) {
    const check = await images.inspect(slide.file);
    if (!check.ok) {
      rejections.push({ row: slide.row, key: slide.file, reason: `picture ${check.reason}` });
      continue;
    }
    if (await db.heroSlide.findUnique({ where: { code: slide.code }, select: { id: true } })) {
      unchanged += 1;
      continue;
    }
    if (!storage) {
      created += 1; // would be created
      continue;
    }
    const { bytes, contentType } = await images.read(slide.file);
    const { width, height } = await sharp(bytes).metadata();
    const objectKey = `heroes/${slide.file}`;
    await storage.upload(objectKey, bytes, contentType);

    const [product, weaver] = await Promise.all([
      db.product.findUniqueOrThrow({ where: { code: slide.productCode }, select: { id: true } }),
      db.weaver.findUniqueOrThrow({ where: { code: slide.weaverCode }, select: { id: true } }),
    ]);
    await db.$transaction(async (tx) => {
      const media = await tx.mediaAsset.upsert({
        where: { objectKey },
        update: {},
        create: {
          objectKey,
          altText: slide.alt,
          focalX: slide.focalX,
          focalY: slide.focalY,
          width: width ?? 1,
          height: height ?? 1,
          credit: slide.credit,
        },
      });
      await tx.heroSlide.create({
        data: {
          code: slide.code,
          story: slide.story,
          mediaId: media.id,
          productId: product.id,
          weaverId: weaver.id,
          theme: slide.theme,
          headline: slide.headline,
          body: slide.body,
          primaryLabel: slide.primary.label,
          primaryKind: slide.primary.kind,
          primaryRef: slide.primary.ref,
          secondaryLabel: slide.secondary?.label ?? null,
          secondaryKind: slide.secondary?.kind ?? null,
          reviewNote: slide.reviewNote,
        },
      });
    });
    created += 1;
  }
  return { created, unchanged, rejections };
}

// Reading and saving one product for staff. Every change checks permission and the
// product's version inside a transaction, so nobody overwrites an edit they have not seen.
import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { Prisma, type ProductStatus } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { assertPermission, audit } from "@/modules/access/guard";
import { ImageRejected, prepareFromMaster, storePrepared } from "@/modules/media/image-service";
import { createSupabaseStorage, type MediaStorage } from "@/modules/media/storage";
import { toPicture, type Picture } from "@/modules/storefront/picture";
import { pictureFields, syncVariations } from "../import/write";
import { slugify } from "../import/slug";
import { ensureTerms } from "../terms";
import { mayViewPrices } from "./products";
import { stitchOptionsSchema } from "@/modules/cart/config";
import { getPolicy } from "@/modules/pricing/policy";
import type { PricingPolicy } from "@/modules/pricing/quote";
import { isSaree, NO_OPTIONS, stitchingProblem, type Personalisation } from "./personalisation-rules";
import { categoryOptions } from "./query";
import { planVariants, rehomePhotos, toEditorVariant, variantSelect, writeVariants, type EditorVariant, type VariantSaveProblem } from "./variants";
import { draftCode, MAX_UPLOAD_BYTES, MIN_UPLOAD_HEIGHT, MIN_UPLOAD_WIDTH, missingForLive, PASSPORT_FIELDS, productSchema, productSlug, TEXT_FIELDS } from "./editor-rules";

export type EditorImage = { id: string; altText: string; picture: Picture | null; hasTryOnSize: boolean; isCover: boolean; isTryOn: boolean; variantId: string | null };

type TextKey = (typeof TEXT_FIELDS)[number] | (typeof PASSPORT_FIELDS)[number] | "description";
const TEXT_KEYS: TextKey[] = [...TEXT_FIELDS, ...PASSPORT_FIELDS, "description"];

export type EditorProduct = Record<TextKey, string> & {
  id: string;
  code: string;
  slug: string;
  name: string;
  status: ProductStatus;
  version: number;
  categoryId: string | null;
  collectionIds: string[];
  tryOnAllowed: boolean;
  images: EditorImage[];
  variants: EditorVariant[];
  personalisation: Personalisation;
  /** Prices are present in `variants` only for those who may see them. */
  showPrices: boolean;
  weaver: { name: string; location: string; state: string } | null;
};

export type EditorOptions = {
  categories: { id: string; label: string }[];
  collections: { id: string; name: string }[];
  /** Words already in use, offered as suggestions so spellings stay the same. */
  suggestions: Record<(typeof TEXT_FIELDS)[number], string[]>;
  /** Blouse choices already offered on other sarees. */
  stitchingSuggestions: Personalisation["stitching"];
  /** The live rates and days, to show what a choice will cost. Read only here. */
  policy: PricingPolicy;
};

const storedOptions = (value: unknown) => stitchOptionsSchema.safeParse(value).data ?? NO_OPTIONS;

const imageSelect = { id: true, altText: true, baseKey: true, kinds: true, isCover: true, isTryOn: true, variantId: true } satisfies Prisma.ProductImageSelect;
const toEditorImage = (i: Prisma.ProductImageGetPayload<{ select: typeof imageSelect }>): EditorImage => ({
  id: i.id,
  altText: i.altText,
  picture: toPicture(i, "recent"),
  hasTryOnSize: i.kinds.includes("TRY_ON"),
  isCover: i.isCover,
  isTryOn: i.isTryOn,
  variantId: i.variantId,
});

export async function getEditorOptions(actorId: string): Promise<EditorOptions> {
  await assertPermission(actorId, "catalog.view");
  const db = getDb();
  const [categories, collections, products, policy] = await Promise.all([
    db.category.findMany({ select: { id: true, name: true, parentId: true, position: true } }),
    db.collection.findMany({ select: { id: true, name: true }, orderBy: [{ position: "asc" }, { name: "asc" }] }),
    db.product.findMany({ select: { productType: true, weave: true, fabric: true, state: true, region: true, craft: true, occasion: true, stitchingOptions: true } }),
    getPolicy(),
  ]);
  const offered = (key: keyof Personalisation["stitching"]) => [...new Set(products.flatMap((p) => storedOptions(p.stitchingOptions)[key]))].sort();
  const used = (field: (typeof TEXT_FIELDS)[number]) => [...new Set(products.flatMap((p) => p[field] ?? []))].sort();
  return {
    categories: categoryOptions(categories),
    collections,
    suggestions: Object.fromEntries(TEXT_FIELDS.map((f) => [f, used(f)])) as EditorOptions["suggestions"],
    stitchingSuggestions: { designs: offered("designs"), necklines: offered("necklines"), sleeves: offered("sleeves"), linings: offered("linings") },
    policy,
  };
}

export async function getProductForEdit(actorId: string, productId: string): Promise<EditorProduct | null> {
  await assertPermission(actorId, "catalog.view");
  if (!z.uuid().safeParse(productId).success) return null;
  const p = await getDb().product.findUnique({
    where: { id: productId },
    include: {
      images: { orderBy: [{ position: "asc" }, { id: "asc" }], select: imageSelect },
      collections: { select: { collectionId: true } },
      weaver: { select: { name: true, location: true, state: true } },
      variants: { select: variantSelect, orderBy: [{ colour: "asc" }, { createdAt: "asc" }, { sku: "asc" }] },
    },
  });
  if (!p) return null;
  const showPrices = await mayViewPrices(actorId);
  return {
    ...(Object.fromEntries(TEXT_KEYS.map((k) => [k, p[k] ?? ""])) as Record<TextKey, string>),
    id: p.id,
    code: p.code,
    slug: p.slug,
    name: p.name,
    status: p.status,
    version: p.version,
    categoryId: p.categoryId,
    collectionIds: p.collections.map((c) => c.collectionId),
    tryOnAllowed: p.tryOnAllowed,
    images: p.images.map(toEditorImage),
    variants: p.variants.map((v) => toEditorVariant(v, showPrices)),
    personalisation: { customColourAllowed: p.customColourAllowed, stitchingAllowed: p.stitchingAllowed, stitching: storedOptions(p.stitchingOptions) },
    showPrices,
    weaver: p.weaver,
  };
}

export type SaveProblem = "invalid" | "missing" | "conflict" | "live" | "category" | "collection" | "images" | "tryon" | "saree-only" | "options" | VariantSaveProblem;
/** The SKUs and photo links as stored, so the open editor knows each new SKU's id. */
export type Saved = { variants: EditorVariant[]; photos: Record<string, string | null> };
export type SaveResult = ({ ok: true; id: string; version: number } & Saved) | { ok: false; problem: SaveProblem; missing?: string[] };

const fail = (problem: SaveProblem, missing?: string[]): SaveResult => ({ ok: false, problem, missing });

/** Locks the product so two saves are taken one after the other. */
const lock = (tx: Prisma.TransactionClient, productId: string) => tx.$queryRaw`SELECT id FROM product WHERE id = ${productId}::uuid FOR UPDATE`;

/** Create a draft (no id) or save a product. A name is all a draft needs. */
export async function saveProduct(actorId: string, productId: string | null, version: number, raw: unknown): Promise<SaveResult> {
  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) return fail("invalid");
  if (productId && !z.uuid().safeParse(productId).success) return fail("missing");
  const input = parsed.data;
  const fields = { name: input.name, ...(Object.fromEntries(TEXT_KEYS.map((k) => [k, input[k] || null])) as Record<TextKey, string | null>) };

  return getDb().$transaction(
    async (tx): Promise<SaveResult> => {
      await assertPermission(actorId, "catalog.edit", tx);
      if (productId) await lock(tx, productId);
      const current = productId
        ? await tx.product.findUnique({ where: { id: productId }, include: { images: { select: imageSelect }, collections: { select: { collectionId: true } } } })
        : null;
      if (productId && !current) return fail("missing");
      if (current && current.version !== version) return fail("conflict");

      // Category and collections belong to their own grant, even inside this form.
      const before = new Set(current?.collections.map((c) => c.collectionId) ?? []);
      const added = [...new Set(input.collectionIds)].filter((id) => !before.has(id));
      const removed = [...before].filter((id) => !input.collectionIds.includes(id));
      if (input.categoryId !== (current?.categoryId ?? null) || added.length || removed.length) {
        const granted = await assertPermission(actorId, "catalog.collection.manage", tx).then(() => true, () => false);
        if (!granted) return fail("grant");
      }
      if (input.categoryId && !(await tx.category.findUnique({ where: { id: input.categoryId }, select: { id: true } }))) return fail("category");
      if (added.length && (await tx.collection.count({ where: { id: { in: added } } })) !== added.length) return fail("collection");

      // Only photos this product already has; new ones arrive through the upload.
      const known = new Map(current?.images.map((i) => [i.id, i]) ?? []);
      const kept = input.images;
      if (new Set(kept.map((i) => i.id)).size !== kept.length || kept.some((i) => !known.has(i.id))) return fail("images");
      const keptIds = new Set(kept.map((i) => i.id));
      const coverId = input.coverId && keptIds.has(input.coverId) ? input.coverId : null;
      const tryOnId = input.tryOnImageId && keptIds.has(input.tryOnImageId) ? input.tryOnImageId : null;
      if (input.tryOnAllowed && (!fields.productType || !tryOnId || !known.get(tryOnId)!.kinds.includes("TRY_ON"))) return fail("tryon");

      // Eligibility and choices have their own grant, even inside this form.
      const was = {
        customColourAllowed: current?.customColourAllowed ?? false,
        stitchingAllowed: current?.stitchingAllowed ?? false,
        stitching: storedOptions(current?.stitchingOptions),
      };
      const wanted = input.personalisation;
      let personalisation: Prisma.ProductUpdateInput = {};
      if (wanted) {
        const next = { ...wanted, stitching: wanted.stitchingAllowed ? wanted.stitching : NO_OPTIONS };
        const refused = stitchingProblem(next, fields.productType);
        if (refused) return fail(refused.problem, "missing" in refused ? refused.missing : undefined);
        const changed =
          next.customColourAllowed !== was.customColourAllowed ||
          next.stitchingAllowed !== was.stitchingAllowed ||
          (next.stitchingAllowed && JSON.stringify(next.stitching) !== JSON.stringify(was.stitching));
        if (changed) {
          const granted = await assertPermission(actorId, "catalog.customisation.manage", tx).then(() => true, () => false);
          if (!granted) return fail("grant");
          personalisation = {
            customColourAllowed: next.customColourAllowed,
            stitchingAllowed: next.stitchingAllowed,
            stitchingOptions: next.stitchingAllowed ? next.stitching : Prisma.DbNull,
          };
        }
      } else if (was.stitchingAllowed && !isSaree(fields.productType)) return fail("saree-only");

      if (current?.status === "PUBLISHED") {
        const missing = missingForLive({ ...fields, categoryId: input.categoryId, weaverId: current.weaverId, photos: kept.length });
        if (missing.length) return fail("live", missing);
      }

      // Checked before anything is written, so a refused SKU leaves the whole product as it was.
      const planned = input.variants ? await planVariants(tx, actorId, current?.id ?? null, current?.status ?? "DRAFT", input.variants) : null;
      if (planned && !planned.ok) return fail(planned.problem, planned.missing);

      let id: string;
      let next = 1;
      if (current) {
        id = current.id;
        next = current.version + 1;
        // The address stays as it was, so links keep working after a rename.
        await tx.product.update({ where: { id }, data: { ...fields, ...personalisation, categoryId: input.categoryId, tryOnAllowed: input.tryOnAllowed, version: next } as Prisma.ProductUncheckedUpdateInput });
      } else {
        let code = draftCode(randomBytes(3).toString("hex"));
        while (await tx.product.findUnique({ where: { code }, select: { id: true } })) code = draftCode(randomBytes(3).toString("hex"));
        const slugs = await tx.product.findMany({ where: { slug: { startsWith: slugify(input.name) } }, select: { slug: true } });
        const slug = productSlug(input.name, code, new Set(slugs.map((s) => s.slug)));
        id = (await tx.product.create({ data: { ...fields, ...(personalisation as Prisma.ProductUncheckedCreateInput), code, slug, categoryId: input.categoryId }, select: { id: true } })).id;
      }

      if (removed.length) await tx.collectionProduct.deleteMany({ where: { productId: id, collectionId: { in: removed } } });
      for (const collectionId of added) {
        // Joins the end of that collection, leaving everyone else's place alone.
        const last = await tx.collectionProduct.aggregate({ where: { collectionId }, _max: { position: true } });
        await tx.collectionProduct.create({ data: { collectionId, productId: id, position: (last._max.position ?? -1) + 1 } });
      }

      const skuIds = planned ? await writeVariants(tx, id, input.variants!, planned.plan) : new Map<string, string>();
      // A live product may have just gained a new weave or colour. A draft adds nothing.
      await ensureTerms(tx, id);

      if (current) {
        const dropped = [...known.keys()].filter((i) => !keptIds.has(i));
        // Only the records go. The files stay, because past orders may show them.
        if (dropped.length) await tx.productImage.deleteMany({ where: { id: { in: dropped } } });
        // Cleared first: only one picture of a product may be the cover at any moment.
        await tx.productImage.updateMany({ where: { productId: id }, data: { isCover: false, isTryOn: false } });
        for (const [position, image] of kept.entries()) {
          // Left out: stays as it is. A key that no longer names a SKU means every SKU.
          const variantId = image.variantKey === undefined ? undefined : image.variantKey === null ? null : (skuIds.get(image.variantKey) ?? null);
          await tx.productImage.update({ where: { id: image.id }, data: { position, altText: image.altText, variantId, isCover: image.id === coverId, isTryOn: image.id === tryOnId } });
        }
      }
      if (planned) await rehomePhotos(tx, id);

      await audit(tx, actorId, {
        action: current ? "product.update" : "product.create",
        target: `product:${id}`,
        before: current ? { name: current.name, categoryId: current.categoryId, photos: known.size } : undefined,
        after: { name: fields.name, categoryId: input.categoryId, photos: kept.length, collectionsAdded: added, collectionsRemoved: removed, skus: planned?.plan.changes ?? null, personalisation: Object.keys(personalisation).length ? wanted : null },
      });
      const showPrices = await mayViewPrices(actorId);
      const variants = await tx.variant.findMany({ where: { productId: id }, select: variantSelect, orderBy: [{ colour: "asc" }, { createdAt: "asc" }, { sku: "asc" }] });
      const photos = await tx.productImage.findMany({ where: { productId: id }, select: { id: true, variantId: true } });
      return { ok: true, id, version: next, variants: variants.map((v) => toEditorVariant(v, showPrices)), photos: Object.fromEntries(photos.map((i) => [i.id, i.variantId])) };
    },
    { timeout: 60_000 },
  ).catch((error: unknown) => {
    // Another save took the SKU between the check and the write.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return fail("duplicate");
    throw error;
  });
}

export type UploadResult = { ok: true; image: EditorImage; version: number } | { ok: false; problem: "denied" | "missing" | "conflict" | "duplicate" | "image"; message?: string };

/**
 * One new photo. The file is checked and stored first, in a folder of its own, so a
 * failure leaves the pictures already on the product exactly as they were.
 */
export async function addProductImage(actorId: string, productId: string, version: number, bytes: Buffer, storage: () => MediaStorage = createSupabaseStorage): Promise<UploadResult> {
  await assertPermission(actorId, "catalog.edit");
  if (!z.uuid().safeParse(productId).success) return { ok: false, problem: "missing" };
  const db = getDb();
  const product = await db.product.findUnique({ where: { id: productId }, select: { code: true, name: true, version: true } });
  if (!product) return { ok: false, problem: "missing" };
  if (product.version !== version) return { ok: false, problem: "conflict" };
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, problem: "image", message: "The photo must be 4 MB or smaller." };

  // The type is read from the bytes, never from the file's name.
  const extension = bytes[0] === 0xff ? "jpg" : bytes[0] === 0x89 ? "png" : "webp";
  let prepared;
  try {
    prepared = await prepareFromMaster({ owner: "products", ownerCode: product.code, fileName: `${product.code}-${randomBytes(4).toString("hex")}.${extension}`, bytes, tryOn: true });
  } catch (error) {
    if (error instanceof ImageRejected) return { ok: false, problem: "image", message: "Use a JPEG, PNG or WebP photo." };
    throw error;
  }
  const { width, height } = prepared.master;
  if (width < MIN_UPLOAD_WIDTH || height < MIN_UPLOAD_HEIGHT) {
    return { ok: false, problem: "image", message: `The photo is ${width}×${height} pixels. It must be at least ${MIN_UPLOAD_WIDTH}×${MIN_UPLOAD_HEIGHT}.` };
  }
  if (await db.productImage.findFirst({ where: { productId, sourceChecksum: prepared.master.checksum }, select: { id: true } })) return { ok: false, problem: "duplicate" };
  await storePrepared(storage(), prepared);

  return db.$transaction(
    async (tx): Promise<UploadResult> => {
      await assertPermission(actorId, "catalog.edit", tx);
      await lock(tx, productId);
      const now = await tx.product.findUnique({ where: { id: productId }, select: { version: true } });
      if (now?.version !== version) return { ok: false, problem: "conflict" };
      const last = await tx.productImage.aggregate({ where: { productId }, _max: { position: true }, _count: true });
      const image = await tx.productImage.create({
        data: {
          productId,
          identifier: prepared.identifier,
          role: last._count === 0 ? "FRONT" : "OTHER",
          position: (last._max.position ?? -1) + 1,
          altText: `${product.name} (image ${last._count + 1})`,
          sourceWidth: width,
          sourceHeight: height,
          masterWidth: width,
          masterHeight: height,
          ...pictureFields(prepared),
        },
        select: imageSelect,
      });
      await syncVariations(tx, { productImageId: image.id }, prepared);
      await tx.product.update({ where: { id: productId }, data: { version: version + 1 } });
      await audit(tx, actorId, { action: "product.image.add", target: `product:${productId}`, after: { imageId: image.id } });
      return { ok: true, image: toEditorImage(image), version: version + 1 };
    },
    { timeout: 60_000 },
  );
}

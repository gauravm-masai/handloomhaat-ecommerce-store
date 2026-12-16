// Fictional makers and pieces for tests that change who made something. Everything
// carries the run's marker, so it can be removed afterwards.
import type { PrismaClient, ProductStatus } from "../../src/generated/prisma/client";

export async function makeMaker(db: PrismaClient, marker: string, name: string) {
  return db.weaver.create({
    data: { code: `WV-NEW-${name}-${marker}`, slug: `${name}-${marker}`, name: `${name} ${marker}`, location: "Pochampally", state: "Telangana", specialities: ["Ikat"], story: "A fictional maker." },
  });
}

export async function makePiece(db: PrismaClient, marker: string, name: string, status: ProductStatus, weaverId: string | null) {
  const category = await db.category.findFirstOrThrow({ select: { id: true } });
  const code = `HH-TEST-${name}-${marker}`;
  return db.product.create({
    data: {
      code,
      slug: code.toLowerCase(),
      name: `${name} piece ${marker}`,
      status,
      publishedAt: status === "PUBLISHED" ? new Date() : null,
      categoryId: category.id,
      weaverId,
      weave: "Ikat",
      state: "Telangana",
      fabric: "Silk",
      technique: "Tie and dye",
      variants: { create: { sku: code, pricePaise: 500_000n } },
    },
  });
}

/** Call after any order for these pieces has been removed. */
export async function purgeCatalogue(db: PrismaClient, marker: string) {
  await db.heroSlide.deleteMany({ where: { code: { contains: marker } } });
  await db.mediaAsset.deleteMany({ where: { objectKey: { contains: marker } } });
  await db.variant.deleteMany({ where: { product: { code: { contains: marker } } } });
  await db.product.deleteMany({ where: { code: { contains: marker } } });
  await db.weaver.deleteMany({ where: { code: { contains: marker } } });
}

/** An order with one stitched line and its job, written straight to the database for browser tests. Remove with purgeShopper. */
export async function makeJob(db: PrismaClient, marker: string, piece: { id: string }, weaverId: string) {
  const customer = await db.customer.create({ data: { email: `${marker}@checkout-test.invalid`, name: "Asha", birthDate: new Date("1990-01-01") }, select: { id: true } });
  const attempt = await db.checkoutAttempt.create({
    data: { customerId: customer.id, purpose: "PURCHASE", status: "CONFIRMED", cartVersion: 0n, quoteHash: marker, quoteJson: {} },
    select: { id: true },
  });
  const variant = await db.variant.findFirstOrThrow({ where: { productId: piece.id }, select: { id: true } });
  const due = new Date(Date.now() + 12 * 86_400_000);
  await db.order.create({
    data: {
      customerId: customer.id,
      checkoutAttemptId: attempt.id,
      confirmedAt: new Date(),
      addressSnapshot: {},
      policySnapshot: {},
      promisedDate: due,
      totalPaise: 579_900n,
      items: {
        create: {
          lineNumber: 1,
          productId: piece.id,
          sourceVariantId: variant.id,
          weaverId,
          productName: `Job piece ${marker}`,
          weaverName: "Test maker",
          weave: "Ikat",
          state: "Telangana",
          fabric: "Silk",
          productSnapshot: { colour: "Indigo" },
          configSnapshot: { stitching: { designs: "Princess cut", sleeves: "Sleeveless" }, customColour: null, measurements: { bust: 144, waist: 121 } },
          customised: true,
          quantity: 1,
          unitPricePaise: 500_000n,
          stitchingPaise: 79_900n,
          unitAllocations: [],
          productionJob: { create: { weaverId, dueDate: due } },
        },
      },
    },
  });
  return customer.id;
}

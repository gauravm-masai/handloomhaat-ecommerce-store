-- AlterTable
ALTER TABLE "offer" DROP COLUMN "eligibility";

-- AlterTable
ALTER TABLE "product" ADD COLUMN     "back_style" TEXT,
ADD COLUMN     "closure" TEXT,
ADD COLUMN     "lining" TEXT,
ADD COLUMN     "neckline" TEXT,
ADD COLUMN     "sleeve_style" TEXT;

-- AlterTable
ALTER TABLE "variant" ADD COLUMN     "measurements" JSONB;

-- CreateTable
CREATE TABLE "offer_product" (
    "offer_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,

    CONSTRAINT "offer_product_pkey" PRIMARY KEY ("offer_id","product_id")
);

-- CreateTable
CREATE TABLE "offer_collection" (
    "offer_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,

    CONSTRAINT "offer_collection_pkey" PRIMARY KEY ("offer_id","collection_id")
);

-- CreateIndex
CREATE INDEX "offer_product_product_id_idx" ON "offer_product"("product_id");

-- CreateIndex
CREATE INDEX "offer_collection_collection_id_idx" ON "offer_collection"("collection_id");

-- AddForeignKey
ALTER TABLE "offer_product" ADD CONSTRAINT "offer_product_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_product" ADD CONSTRAINT "offer_product_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_collection" ADD CONSTRAINT "offer_collection_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_collection" ADD CONSTRAINT "offer_collection_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "collection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand written: keep the new tables closed to Supabase's Data API.
ALTER TABLE "offer_product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "offer_collection" ENABLE ROW LEVEL SECURITY;

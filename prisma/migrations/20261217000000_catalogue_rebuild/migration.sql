-- Catalogue rebuild. The picture tables change shape (one logical picture with
-- many stored sizes), so they must be empty when this runs. The reset command
-- empties them first; this guard stops the migration if that was not done.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "product_image") OR EXISTS (SELECT 1 FROM "portfolio_item") THEN
    RAISE EXCEPTION 'catalogue rebuild: run npm run catalog:reset before this migration (product_image or portfolio_item still has rows)';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "image_role" AS ENUM ('FRONT', 'DETAIL', 'OTHER');

-- CreateEnum
CREATE TYPE "image_variation_kind" AS ENUM ('THUMBNAIL', 'SMALL', 'MEDIUM', 'LARGE', 'XL', 'XXL', 'ZOOM', 'TRY_ON');

-- DropIndex
DROP INDEX "product_image_product_id_object_key_key";

-- AlterTable
ALTER TABLE "portfolio_item" DROP COLUMN "image_key",
ADD COLUMN     "base_key" TEXT NOT NULL,
ADD COLUMN     "identifier" TEXT NOT NULL,
ADD COLUMN     "kinds" "image_variation_kind"[],
ADD COLUMN     "master_bytes" INTEGER NOT NULL,
ADD COLUMN     "master_key" TEXT NOT NULL,
ADD COLUMN     "processing_version" TEXT NOT NULL,
ADD COLUMN     "source_checksum" TEXT NOT NULL,
ADD COLUMN     "source_height" INTEGER NOT NULL,
ADD COLUMN     "source_width" INTEGER NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version_hash" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "product_image" DROP COLUMN "object_key",
ADD COLUMN     "base_key" TEXT NOT NULL,
ADD COLUMN     "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "enlarged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "identifier" TEXT NOT NULL,
ADD COLUMN     "kinds" "image_variation_kind"[],
ADD COLUMN     "master_bytes" INTEGER NOT NULL,
ADD COLUMN     "master_height" INTEGER NOT NULL,
ADD COLUMN     "master_key" TEXT NOT NULL,
ADD COLUMN     "master_width" INTEGER NOT NULL,
ADD COLUMN     "processing_version" TEXT NOT NULL,
ADD COLUMN     "role" "image_role" NOT NULL,
ADD COLUMN     "source_checksum" TEXT NOT NULL,
ADD COLUMN     "source_height" INTEGER NOT NULL,
ADD COLUMN     "source_width" INTEGER NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version_hash" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "image_variation" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_image_id" UUID,
    "portfolio_item_id" UUID,
    "kind" "image_variation_kind" NOT NULL,
    "object_key" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "mime_type" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "processing_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "image_variation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory" (
    "variant_id" UUID NOT NULL,
    "on_hand" INTEGER NOT NULL,
    "low_stock_at" INTEGER NOT NULL DEFAULT 3,
    "dev_seed" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("variant_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "image_variation_object_key_key" ON "image_variation"("object_key");

-- CreateIndex
CREATE UNIQUE INDEX "image_variation_product_image_id_kind_key" ON "image_variation"("product_image_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "image_variation_portfolio_item_id_kind_key" ON "image_variation"("portfolio_item_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_item_weaver_id_identifier_key" ON "portfolio_item"("weaver_id", "identifier");

-- CreateIndex
CREATE INDEX "product_status_published_at_idx" ON "product"("status", "published_at");

-- CreateIndex
CREATE UNIQUE INDEX "product_image_product_id_identifier_key" ON "product_image"("product_id", "identifier");

-- AddForeignKey
ALTER TABLE "image_variation" ADD CONSTRAINT "image_variation_product_image_id_fkey" FOREIGN KEY ("product_image_id") REFERENCES "product_image"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "image_variation" ADD CONSTRAINT "image_variation_portfolio_item_id_fkey" FOREIGN KEY ("portfolio_item_id") REFERENCES "portfolio_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand written: a stored file belongs to exactly one picture.
ALTER TABLE "image_variation" ADD CONSTRAINT "image_variation_one_parent" CHECK (
  ("product_image_id" IS NOT NULL) <> ("portfolio_item_id" IS NOT NULL)
);
ALTER TABLE "image_variation" ADD CONSTRAINT "image_variation_size_positive" CHECK (
  "width" > 0 AND "height" > 0 AND "size_bytes" > 0
);

-- Hand written: a price is always above zero, stock is never negative.
ALTER TABLE "variant" ADD CONSTRAINT "variant_price_positive" CHECK ("price_paise" > 0);
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_not_negative" CHECK ("on_hand" >= 0 AND "low_stock_at" >= 0);

-- Hand written: a picture is stored under its own folder in the right bucket path.
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_position_valid" CHECK ("position" >= 0);
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_base_key_shape" CHECK ("base_key" LIKE 'products/%');
ALTER TABLE "portfolio_item" ADD CONSTRAINT "portfolio_item_base_key_shape" CHECK ("base_key" LIKE 'weavers/%');

-- A saved piece can now remember the choices it left the bag with (size, blouse
-- stitching, custom colour, quantity). A plain heart has an empty config_key.
ALTER TABLE "wishlist_item" DROP CONSTRAINT "wishlist_item_pkey";

ALTER TABLE "wishlist_item"
  ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN "variant_id" UUID,
  ADD COLUMN "config_key" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "config_snapshot" JSONB,
  ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "saved_price_paise" BIGINT,
  ADD CONSTRAINT "wishlist_item_pkey" PRIMARY KEY ("id"),
  ADD CONSTRAINT "wishlist_item_quantity_check" CHECK ("quantity" >= 1),
  ADD CONSTRAINT "wishlist_item_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "wishlist_item_customer_id_product_id_config_key_key" ON "wishlist_item"("customer_id", "product_id", "config_key");
CREATE INDEX "wishlist_item_variant_id_idx" ON "wishlist_item"("variant_id");

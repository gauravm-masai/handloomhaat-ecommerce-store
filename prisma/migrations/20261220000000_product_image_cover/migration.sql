-- The listing cover is chosen apart from the gallery order (PRD-03 J02).
-- With none chosen, the first picture is the cover, as before.
ALTER TABLE "product_image" ADD COLUMN "is_cover" BOOLEAN NOT NULL DEFAULT false;

-- One chosen cover for each product.
CREATE UNIQUE INDEX "product_image_one_cover" ON "product_image" ("product_id") WHERE "is_cover";

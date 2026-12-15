-- AlterTable
ALTER TABLE "nav_item" ADD COLUMN     "media_id" UUID;

-- AlterTable
ALTER TABLE "taxonomy_term" ADD COLUMN     "map_x" DOUBLE PRECISION,
ADD COLUMN     "map_y" DOUBLE PRECISION;

-- AddForeignKey
ALTER TABLE "nav_item" ADD CONSTRAINT "nav_item_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media_asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Hand written: a marker sits on the map, both numbers or neither.
ALTER TABLE "taxonomy_term" ADD CONSTRAINT "taxonomy_term_map_position" CHECK (
  ("map_x" IS NULL) = ("map_y" IS NULL)
  AND ("map_x" IS NULL OR ("map_x" BETWEEN 0 AND 100 AND "map_y" BETWEEN 0 AND 100))
);

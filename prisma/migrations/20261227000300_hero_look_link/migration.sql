-- The first (brand) hero slide shows the maroon Kanjeevaram saree, so it now carries that product and offers "Shop this look".
UPDATE "hero_slide" SET "product_id" = (SELECT "id" FROM "product" WHERE "code" = 'HH-SAR-001')
WHERE "fallback" = true AND "product_id" IS NULL;

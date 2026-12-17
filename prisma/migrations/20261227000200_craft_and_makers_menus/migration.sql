-- Header: "Weaves" becomes "Craft" with a menu, "Our Weavers" becomes "Makers", and
-- Ethnic Wear gets a Weaves column like Sarees has. Existing rows are renamed, not replaced.

-- Craft: Weaves, Regions (the states) and Fabrics, listed from live products.
UPDATE "nav_item" SET "label" = 'Craft',
  "media_id" = (SELECT "id" FROM "media_asset" WHERE "object_key" = 'heroes/17-HH-SAR-007.png')
WHERE "menu" = 'HEADER' AND "parent_id" IS NULL AND "label" = 'Weaves';

INSERT INTO "nav_item" ("menu", "parent_id", "label", "source", "position")
SELECT 'HEADER', t."id", c."label", c."source"::"nav_source", c."position"
FROM "nav_item" t
CROSS JOIN (VALUES ('Weaves', 'WEAVE', 0), ('Regions', 'STATE', 1), ('Fabrics', 'FABRIC', 2)) AS c("label", "source", "position")
WHERE t."menu" = 'HEADER' AND t."parent_id" IS NULL AND t."label" = 'Craft'
  AND NOT EXISTS (SELECT 1 FROM "nav_item" x WHERE x."parent_id" = t."id");

-- Makers (the people).
UPDATE "nav_item" SET "label" = 'Makers'
WHERE "menu" = 'HEADER' AND "parent_id" IS NULL AND "label" = 'Our Weavers';

-- Ethnic Wear: a Weaves column after Category.
UPDATE "nav_item" SET "position" = "position" + 1
WHERE "parent_id" = (SELECT "id" FROM "nav_item" WHERE "menu" = 'HEADER' AND "parent_id" IS NULL AND "label" = 'Ethnic Wear')
  AND "position" >= 1
  AND NOT EXISTS (SELECT 1 FROM "nav_item" w WHERE w."source" = 'WEAVE' AND w."parent_id" = "nav_item"."parent_id");

INSERT INTO "nav_item" ("menu", "parent_id", "label", "source", "position")
SELECT 'HEADER', t."id", 'Weaves', 'WEAVE'::"nav_source", 1
FROM "nav_item" t
WHERE t."menu" = 'HEADER' AND t."parent_id" IS NULL AND t."label" = 'Ethnic Wear'
  AND NOT EXISTS (SELECT 1 FROM "nav_item" w WHERE w."parent_id" = t."id" AND w."source" = 'WEAVE');

-- Homepage fixes (17 Dec review). Additive, plus three small content edits.

-- 1. Brand headlines and hooks for the hero, loaded by `npm run seed:taglines`.
CREATE TABLE "hero_tagline" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "headline" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'AI',
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hero_tagline_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "hero_tagline_headline_key" ON "hero_tagline"("headline");
ALTER TABLE "hero_tagline" ENABLE ROW LEVEL SECURITY;

-- 2. Header: Regions and Collections leave the menu (hidden, not deleted, so Marketing can bring them back).
UPDATE "nav_item" SET "visible" = false
WHERE "menu" = 'HEADER' AND "parent_id" IS NULL AND "label" IN ('Regions', 'Collections');

-- 3. Homepage order: weave and fabric, regions, personal styling, occasions, categories, colours, shop, maker.
UPDATE "home_section" SET "position" = CASE "key"
    WHEN 'weaves' THEN 10 WHEN 'regions' THEN 20 WHEN 'stylist' THEN 30 WHEN 'occasions' THEN 40
    WHEN 'categories' THEN 50 WHEN 'colours' THEN 60 WHEN 'shop' THEN 70 WHEN 'maker' THEN 80
    ELSE "position" END;

-- 4. Personal styling gets its own hook, so it no longer sounds like "Dress for the occasion".
UPDATE "ui_string" SET "text" = 'Not sure where to begin?' WHERE "key" = 'home.stylist.heading' AND "text" = 'What are you dressing for?';
UPDATE "ui_string" SET "text" = 'Tell our AI stylist your budget, fabric or mood and get a shortlist of pieces that work together.' WHERE "key" = 'home.stylist.body' AND "text" LIKE 'Start with an occasion%';

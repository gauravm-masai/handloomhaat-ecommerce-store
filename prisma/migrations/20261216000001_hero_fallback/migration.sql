-- A slide's label is optional: the story's own label comes from ui_string.
ALTER TABLE "hero_slide" ALTER COLUMN "label" DROP NOT NULL;

-- The approved fallback hero is one published record.
ALTER TABLE "hero_slide" ADD COLUMN "fallback" BOOLEAN NOT NULL DEFAULT false;

-- Hand written: at most one fallback slide.
CREATE UNIQUE INDEX "hero_slide_one_fallback" ON "hero_slide" ("fallback") WHERE "fallback";

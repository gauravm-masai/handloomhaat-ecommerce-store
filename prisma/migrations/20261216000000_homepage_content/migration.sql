
-- CreateEnum
CREATE TYPE "taxonomy_kind" AS ENUM ('WEAVE', 'FABRIC', 'COLOUR', 'STATE', 'REGION', 'OCCASION');

-- CreateEnum
CREATE TYPE "hero_story" AS ENUM ('INSPIRE', 'DISCOVER', 'CONNECT');

-- CreateEnum
CREATE TYPE "link_kind" AS ENUM ('PRODUCT', 'WEAVER', 'TERM', 'PATH');

-- CreateEnum
CREATE TYPE "nav_menu" AS ENUM ('HEADER', 'FOOTER');

-- CreateEnum
CREATE TYPE "nav_source" AS ENUM ('WEAVE', 'FABRIC', 'OCCASION', 'STATE', 'REGION', 'COLOUR', 'COLLECTION', 'CATEGORY');

-- CreateTable
CREATE TABLE "media_asset" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "object_key" TEXT NOT NULL,
    "alt_text" TEXT NOT NULL,
    "focal_x" INTEGER NOT NULL DEFAULT 50,
    "focal_y" INTEGER NOT NULL DEFAULT 50,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "credit" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxonomy_term" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" "taxonomy_kind" NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "media_id" UUID,
    "position" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "taxonomy_term_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hero_slide" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "story" "hero_story" NOT NULL,
    "media_id" UUID NOT NULL,
    "product_id" UUID,
    "weaver_id" UUID,
    "theme" TEXT,
    "label" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "primary_label" TEXT NOT NULL,
    "primary_kind" "link_kind" NOT NULL,
    "primary_ref" TEXT,
    "secondary_label" TEXT,
    "secondary_kind" "link_kind",
    "secondary_ref" TEXT,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "starts_at" TIMESTAMPTZ(3),
    "ends_at" TIMESTAMPTZ(3),
    "review_note" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hero_slide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ui_string" (
    "key" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "href" TEXT,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ui_string_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "nav_item" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "menu" "nav_menu" NOT NULL,
    "parent_id" UUID,
    "label" TEXT NOT NULL,
    "href" TEXT,
    "source" "nav_source",
    "position" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "nav_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "home_section" (
    "key" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "home_section_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "newsletter_subscriber" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "newsletter_subscriber_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_asset_object_key_key" ON "media_asset"("object_key");

-- CreateIndex
CREATE UNIQUE INDEX "taxonomy_term_kind_name_key" ON "taxonomy_term"("kind", "name");

-- CreateIndex
CREATE UNIQUE INDEX "taxonomy_term_kind_slug_key" ON "taxonomy_term"("kind", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "hero_slide_code_key" ON "hero_slide"("code");

-- CreateIndex
CREATE INDEX "hero_slide_story_paused_idx" ON "hero_slide"("story", "paused");

-- CreateIndex
CREATE INDEX "nav_item_menu_parent_id_position_idx" ON "nav_item"("menu", "parent_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_subscriber_email_key" ON "newsletter_subscriber"("email");

-- AddForeignKey
ALTER TABLE "taxonomy_term" ADD CONSTRAINT "taxonomy_term_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media_asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hero_slide" ADD CONSTRAINT "hero_slide_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hero_slide" ADD CONSTRAINT "hero_slide_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hero_slide" ADD CONSTRAINT "hero_slide_weaver_id_fkey" FOREIGN KEY ("weaver_id") REFERENCES "weaver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nav_item" ADD CONSTRAINT "nav_item_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "nav_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand written: a picture's focal point is a percentage.
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_focal_range"
  CHECK ("focal_x" BETWEEN 0 AND 100 AND "focal_y" BETWEEN 0 AND 100 AND "width" > 0 AND "height" > 0);

-- Hand written: a slide's links need what they point at.
ALTER TABLE "hero_slide" ADD CONSTRAINT "hero_slide_links_complete" CHECK (
  ("primary_kind" <> 'PRODUCT' OR "product_id" IS NOT NULL) AND
  ("primary_kind" <> 'WEAVER' OR "weaver_id" IS NOT NULL) AND
  ("primary_kind" NOT IN ('TERM', 'PATH') OR "primary_ref" IS NOT NULL) AND
  ("secondary_kind" IS NULL OR "secondary_label" IS NOT NULL) AND
  ("secondary_kind" IS DISTINCT FROM 'PRODUCT' OR "product_id" IS NOT NULL) AND
  ("secondary_kind" IS DISTINCT FROM 'WEAVER' OR "weaver_id" IS NOT NULL) AND
  ("secondary_kind" IS NULL OR "secondary_kind" NOT IN ('TERM', 'PATH') OR "secondary_ref" IS NOT NULL)
);

-- Hand written: an email is stored once, in lower case.
ALTER TABLE "newsletter_subscriber" ADD CONSTRAINT "newsletter_subscriber_email_lower"
  CHECK ("email" = lower("email"));

-- Hand written: keep the new tables closed to Supabase's Data API.
ALTER TABLE "media_asset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "taxonomy_term" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "hero_slide" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ui_string" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "nav_item" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "home_section" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "newsletter_subscriber" ENABLE ROW LEVEL SECURITY;

-- Stories and lookbook: editorial content that points at catalogue products.
-- Cultural heritage needs no table; it is built from taxonomy terms and products.

CREATE TYPE "story_kind" AS ENUM ('MAKER', 'TECHNIQUE', 'OCCASION');
CREATE TYPE "editorial_status" AS ENUM ('DRAFT', 'PUBLISHED', 'PAUSED');

CREATE TABLE "story" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "kind" "story_kind" NOT NULL,
    "title" TEXT NOT NULL,
    "standfirst" TEXT NOT NULL,
    "heading" TEXT NOT NULL,
    "body_one" TEXT NOT NULL,
    "body_two" TEXT NOT NULL,
    "product_id" UUID,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" "editorial_status" NOT NULL DEFAULT 'DRAFT',
    "starts_at" TIMESTAMPTZ(3),
    "ends_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "story_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "look" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "occasion" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "styling" TEXT NOT NULL,
    "story_id" UUID,
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" "editorial_status" NOT NULL DEFAULT 'DRAFT',
    "starts_at" TIMESTAMPTZ(3),
    "ends_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "look_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "look_piece" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "look_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "optional" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "look_piece_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "story_slug_key" ON "story"("slug");
CREATE INDEX "story_status_kind_position_idx" ON "story"("status", "kind", "position");
CREATE UNIQUE INDEX "look_slug_key" ON "look"("slug");
CREATE INDEX "look_status_position_idx" ON "look"("status", "position");
CREATE UNIQUE INDEX "look_piece_look_id_product_id_key" ON "look_piece"("look_id", "product_id");
CREATE INDEX "look_piece_product_id_idx" ON "look_piece"("product_id");

ALTER TABLE "story" ADD CONSTRAINT "story_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "look" ADD CONSTRAINT "look_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "story"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "look_piece" ADD CONSTRAINT "look_piece_look_id_fkey" FOREIGN KEY ("look_id") REFERENCES "look"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "look_piece" ADD CONSTRAINT "look_piece_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

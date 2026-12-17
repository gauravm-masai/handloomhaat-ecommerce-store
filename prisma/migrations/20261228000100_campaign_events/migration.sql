-- Campaign views and clicks: one anonymous row for each, so Marketing can see click-through. Additive only.

-- CreateEnum
CREATE TYPE "campaign_event_kind" AS ENUM ('VIEW', 'CLICK');

-- CreateTable
CREATE TABLE "campaign_event" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_key" TEXT NOT NULL,
    "visitor_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "kind" "campaign_event_kind" NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaign_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campaign_event_event_key_key" ON "campaign_event"("event_key");

-- CreateIndex
CREATE INDEX "campaign_event_campaign_id_kind_occurred_at_idx" ON "campaign_event"("campaign_id", "kind", "occurred_at");

-- AddForeignKey
ALTER TABLE "campaign_event" ADD CONSTRAINT "campaign_event_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

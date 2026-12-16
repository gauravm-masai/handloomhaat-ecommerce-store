-- Campaigns go live on creation and have no planned end (owner override of PRD-05 J02).
-- A deleted campaign is kept for orders and reports.
ALTER TABLE "campaign" ALTER COLUMN "ends_at" DROP NOT NULL;
ALTER TABLE "campaign" ADD COLUMN "deleted_at" TIMESTAMPTZ(3);

-- Only campaigns visible today stay live. Expired and future ones become inactive,
-- so nothing launches by surprise.
UPDATE "campaign" SET "paused" = true WHERE "ends_at" <= now() OR "starts_at" > now();
UPDATE "campaign" SET "ends_at" = NULL WHERE NOT "paused";

-- A collection can be kept to members, apart from the products inside it.
ALTER TABLE "collection" ADD COLUMN "member_only" BOOLEAN NOT NULL DEFAULT false;

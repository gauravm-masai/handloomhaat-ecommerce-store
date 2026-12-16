-- A reopened ticket is a new round of the same case, rated on its own (PRD-06 J09).
-- Additive: existing tickets and ratings are round 1.

ALTER TABLE "ticket" ADD COLUMN "interaction" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "support_rating" ADD COLUMN "interaction" INTEGER NOT NULL DEFAULT 1;

DROP INDEX "support_rating_ticket_id_key";
CREATE UNIQUE INDEX "support_rating_ticket_id_interaction_key" ON "support_rating"("ticket_id", "interaction");

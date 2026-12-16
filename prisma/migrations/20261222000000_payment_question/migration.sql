-- A payment question Human Support asks the Finance Manager about a ticket (PRD-06 J06).
-- Additive only. The staff who asked and answered are recorded by id.

CREATE TABLE "payment_question" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ticket_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "asked_by_id" UUID NOT NULL,
    "asked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed" BOOLEAN,
    "reason" TEXT,
    "answered_by_id" UUID,
    "answered_at" TIMESTAMPTZ(3),

    CONSTRAINT "payment_question_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "payment_question_answered_at_asked_at_idx" ON "payment_question"("answered_at", "asked_at");
CREATE INDEX "payment_question_ticket_id_idx" ON "payment_question"("ticket_id");
CREATE INDEX "payment_question_order_id_idx" ON "payment_question"("order_id");

ALTER TABLE "payment_question" ADD CONSTRAINT "payment_question_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_question" ADD CONSTRAINT "payment_question_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_question" ENABLE ROW LEVEL SECURITY;

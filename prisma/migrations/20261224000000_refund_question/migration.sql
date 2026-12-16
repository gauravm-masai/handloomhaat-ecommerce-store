-- A clarification the Finance Manager asks Customer Support before deciding a refund (PRD-07 J05).
-- Additive only. The staff who asked and answered are recorded by id.

CREATE TABLE "refund_question" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "refund_request_id" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "asked_by_id" UUID NOT NULL,
    "asked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answer" TEXT,
    "answered_by_id" UUID,
    "answered_at" TIMESTAMPTZ(3),

    CONSTRAINT "refund_question_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "refund_question_refund_request_id_idx" ON "refund_question"("refund_request_id");
CREATE INDEX "refund_question_answered_at_asked_at_idx" ON "refund_question"("answered_at", "asked_at");

ALTER TABLE "refund_question" ADD CONSTRAINT "refund_question_refund_request_id_fkey" FOREIGN KEY ("refund_request_id") REFERENCES "refund_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "refund_question" ENABLE ROW LEVEL SECURITY;

-- A return keeps what the customer wrote, and the photos sent with it (private storage).
ALTER TABLE "return_request" ADD COLUMN "note" TEXT NOT NULL DEFAULT '';

CREATE TABLE "return_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "return_request_id" UUID NOT NULL,
    "object_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "return_evidence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "return_evidence_object_key_key" ON "return_evidence"("object_key");
CREATE INDEX "return_evidence_return_request_id_idx" ON "return_evidence"("return_request_id");

ALTER TABLE "return_evidence" ADD CONSTRAINT "return_evidence_return_request_id_fkey" FOREIGN KEY ("return_request_id") REFERENCES "return_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

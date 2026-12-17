-- A shopper's default delivery address (My Account, Addresses). Existing addresses
-- stay non-default; the newest one of each shopper becomes the default so checkout
-- keeps offering the same address first as before.
ALTER TABLE "address" ADD COLUMN "is_default" BOOLEAN NOT NULL DEFAULT false;

UPDATE "address" a SET "is_default" = true
WHERE a."id" = (SELECT b."id" FROM "address" b WHERE b."customer_id" = a."customer_id" ORDER BY b."created_at" DESC, b."id" LIMIT 1);

-- At most one default per shopper, enforced by the database.
CREATE UNIQUE INDEX "address_one_default_per_customer" ON "address"("customer_id") WHERE "is_default";

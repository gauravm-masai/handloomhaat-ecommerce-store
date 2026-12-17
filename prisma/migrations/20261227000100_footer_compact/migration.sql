-- Slim footer: the Account group (My account, Sign in) repeats the account icon in the header, so it is hidden, not deleted.
UPDATE "nav_item" SET "visible" = false
WHERE "menu" = 'FOOTER' AND "parent_id" IS NULL AND "label" = 'Account';

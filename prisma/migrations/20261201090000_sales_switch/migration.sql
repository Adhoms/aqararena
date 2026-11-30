-- AqarArena Sales is turned on per company by the admin. A new company starts without it.
ALTER TABLE "Developer" ADD COLUMN "salesEnabled" BOOLEAN NOT NULL DEFAULT false;

-- A company that already has a sales team keeps it.
UPDATE "Developer" SET "salesEnabled" = true
WHERE EXISTS (SELECT 1 FROM "SalesAccount" WHERE "SalesAccount"."developerId" = "Developer"."id");

-- The last day of a company's free first year of AqarArena Sales.
ALTER TABLE "Developer" ADD COLUMN "salesFreeUntil" DATE;

-- Companies that already have Sales get a full year from now.
UPDATE "Developer" SET "salesFreeUntil" = (CURRENT_DATE + INTERVAL '1 year')::date WHERE "salesEnabled" = true;

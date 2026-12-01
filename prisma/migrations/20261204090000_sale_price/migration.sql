-- The price of each sale, stored when the holder confirms the hold. Sales from before stay without one.
ALTER TABLE "UnitHold" ADD COLUMN "salePrice" DECIMAL(14,2), ADD COLUMN "saleCurrency" "Currency";

-- A price and its currency come together or not at all.
ALTER TABLE "UnitHold" ADD CONSTRAINT "UnitHold_salePrice_currency_check" CHECK (("salePrice" IS NULL) = ("saleCurrency" IS NULL));

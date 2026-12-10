-- Each expense can be paid in its own currency. Existing expenses were in the trip's currency,
-- so they get that currency, a rate of 1 and a trip amount equal to their amount.
ALTER TABLE "Expense" ADD COLUMN "currency" CHAR(3);
ALTER TABLE "Expense" ADD COLUMN "exchangeRate" DECIMAL(18,8) NOT NULL DEFAULT 1;
ALTER TABLE "Expense" ADD COLUMN "tripAmount" DECIMAL(12,2);

UPDATE "Expense" e SET "currency" = t."currency", "tripAmount" = e."amount"
FROM "Trip" t WHERE t."id" = e."tripId";

ALTER TABLE "Expense" ALTER COLUMN "currency" SET NOT NULL;
ALTER TABLE "Expense" ALTER COLUMN "tripAmount" SET NOT NULL;

-- A trip can have a budget, in its currency.
ALTER TABLE "Trip" ADD COLUMN "budget" DECIMAL(12,2);

-- Percent splits keep the percentage given, so the expense can be edited as it was entered.
ALTER TABLE "ExpenseSplit" ADD COLUMN "percent" DECIMAL(5,2);

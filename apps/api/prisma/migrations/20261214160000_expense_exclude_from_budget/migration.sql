-- A shared expense can be left out of the group budget (still split, totalled and settled).
ALTER TABLE "Expense" ADD COLUMN "excludeFromBudget" BOOLEAN NOT NULL DEFAULT false;

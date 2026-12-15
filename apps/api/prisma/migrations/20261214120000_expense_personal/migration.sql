-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "personal" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Expense_tripId_personal_paidById_idx" ON "Expense"("tripId", "personal", "paidById");

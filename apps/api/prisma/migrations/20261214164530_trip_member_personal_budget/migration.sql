-- DropIndex
DROP INDEX "TripChunk_embedding_idx";

-- AlterTable
ALTER TABLE "TripMember" ADD COLUMN     "personalBudget" DECIMAL(12,2);

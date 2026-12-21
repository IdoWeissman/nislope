-- CreateEnum
CREATE TYPE "Language" AS ENUM ('EN', 'HE');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "language" "Language";

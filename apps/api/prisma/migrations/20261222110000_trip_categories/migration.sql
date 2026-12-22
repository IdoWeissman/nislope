-- CreateEnum
CREATE TYPE "CategoryIcon" AS ENUM ('FOOD', 'COFFEE', 'DRINKS', 'GROCERIES', 'SHOPPING', 'GIFT', 'BED', 'CAR', 'BUS', 'TRAIN', 'PLANE', 'BOAT', 'FUEL', 'TICKET', 'MUSEUM', 'MUSIC', 'CAMERA', 'BEACH', 'MOUNTAIN', 'HEALTH', 'LAUNDRY', 'PHONE', 'TAG');

-- CreateEnum
CREATE TYPE "CategoryColor" AS ENUM ('ORANGE', 'PINK', 'PLUM', 'INDIGO', 'CYAN', 'OLIVE', 'BROWN', 'SLATE');

-- CreateTable
CREATE TABLE "TripCategory" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "icon" "CategoryIcon" NOT NULL,
    "color" "CategoryColor" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TripCategory_tripId_nameKey_key" ON "TripCategory"("tripId", "nameKey");

-- AddForeignKey
ALTER TABLE "TripCategory" ADD CONSTRAINT "TripCategory_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;


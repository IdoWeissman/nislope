-- A plan's rough time (morning, afternoon, evening) in place of an exact one.
CREATE TYPE "PartOfDay" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');

ALTER TABLE "Activity" ADD COLUMN "partOfDay" "PartOfDay";

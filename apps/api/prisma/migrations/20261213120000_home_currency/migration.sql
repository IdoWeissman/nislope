-- The currency a person wants amounts also shown in (their own money).
ALTER TABLE "User" ADD COLUMN "homeCurrency" CHAR(3);

-- A web page for the plan (tickets, a menu), and when a plan was taken off the itinerary.
ALTER TABLE "Activity" ADD COLUMN "link" TEXT,
ADD COLUMN "removedAt" TIMESTAMP(3);

-- Car rentals saved before CAR_RENTAL existed: the importer titled them "Car rental…".
-- (A separate migration: Postgres can't use a new enum value in the transaction that added it.)
UPDATE "Booking" SET "type" = 'CAR_RENTAL' WHERE "type" = 'TRANSPORT' AND "title" ILIKE 'Car rental%';

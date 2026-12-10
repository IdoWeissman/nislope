-- Car rentals get their own booking type (they were saved as TRANSPORT).
ALTER TYPE "BookingType" ADD VALUE 'CAR_RENTAL' AFTER 'TRANSPORT';

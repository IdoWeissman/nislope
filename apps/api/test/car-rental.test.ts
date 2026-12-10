import { describe, expect, it } from 'vitest';
import type { BookingSegment } from '../src/generated/prisma/client.js';
import type { BookingModel } from '../src/graphql/models.js';
import { computeReminders, DEFAULT_PREFS } from '../src/bookings/reminders.js';
import { missingFields } from '../src/bookings/service.js';
import { localToInstant } from '../src/lib/time.js';

const TZ = 'Europe/Lisbon';

function booking(over: Partial<BookingModel> & { start?: string; end?: string }): BookingModel {
  const { start, end, ...rest } = over;
  return {
    id: rest.title ?? 'b',
    tripId: 't',
    createdById: 'u',
    type: 'CAR_RENTAL',
    status: 'CONFIRMED',
    source: 'MANUAL',
    title: 'Car rental · Hertz',
    provider: null,
    confirmationCode: null,
    bookingUrl: null,
    startsAt: start ? localToInstant(start, TZ) : null,
    endsAt: end ? localToInstant(end, TZ) : null,
    timeZone: null,
    location: 'Lisbon Airport',
    address: null,
    price: null,
    currency: null,
    travellers: null,
    notes: null,
    details: null,
    placeId: null,
    placeLookupAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    segments: [],
    ...rest,
  } as BookingModel;
}

const flight = (depart: string, number = 'TP 1350') =>
  booking({
    type: 'FLIGHT',
    title: 'Lisbon → Tel Aviv',
    start: depart,
    segments: [
      { id: 's1', number, departsAt: localToInstant(depart, TZ), departTz: TZ } as BookingSegment,
    ],
  });

describe('car rental reminders', () => {
  const car = booking({ start: '2027-05-14T12:00', end: '2027-05-16T18:00' });

  it('reminds 2 hours before the car is due back', () => {
    const [r] = computeReminders([car], DEFAULT_PREFS, TZ);
    expect(r).toMatchObject({
      kind: 'RETURN_CAR',
      title: 'Return the car by 18:00',
      body: 'Car rental · Hertz · Lisbon Airport',
      targetAt: car.endsAt,
    });
    expect(r!.fireAt).toEqual(new Date(car.endsAt!.getTime() - 2 * 3_600_000));
  });

  it('names the flight that leaves after the return on the same day', () => {
    const rs = computeReminders([car, flight('2027-05-16T21:05')], DEFAULT_PREFS, TZ);
    expect(rs.find((r) => r.kind === 'RETURN_CAR')!.body).toBe(
      'Car rental · Hertz · Lisbon Airport. Your flight TP 1350 departs at 21:05 the same day.',
    );
    // A flight the next day, or one that left before the return, isn't mentioned.
    const other = computeReminders(
      [car, flight('2027-05-17T07:00'), flight('2027-05-16T09:00', 'TP 1')],
      DEFAULT_PREFS,
      TZ,
    );
    expect(other.find((r) => r.kind === 'RETURN_CAR')!.body).toBe(
      'Car rental · Hertz · Lisbon Airport',
    );
  });

  it('sends the car back to the drop-off place when it differs', () => {
    const away = booking({
      start: '2027-05-14T12:00',
      end: '2027-05-16T18:00',
      details: { carRental: { dropOffLocation: 'Porto Airport', driverIds: [] } },
    });
    expect(computeReminders([away], DEFAULT_PREFS, TZ)[0]!.body).toBe(
      'Car rental · Hertz · Porto Airport',
    );
  });

  it('follows the check-out setting, and says "pick up" when starting-soon is on', () => {
    expect(computeReminders([car], { ...DEFAULT_PREFS, checkOut: false }, TZ)).toEqual([]);
    const soon = computeReminders([car], { ...DEFAULT_PREFS, startingSoon: true }, TZ);
    expect(soon.find((r) => r.kind === 'STARTING_SOON')!.title).toBe('Pick up the car at 12:00');
  });

  it('skips cancelled rentals and rentals with no drop-off time', () => {
    expect(computeReminders([{ ...car, status: 'CANCELLED' }], DEFAULT_PREFS, TZ)).toEqual([]);
    expect(computeReminders([booking({ start: '2027-05-14T12:00' })], DEFAULT_PREFS, TZ)).toEqual(
      [],
    );
  });
});

describe('car rental missing fields', () => {
  it('asks for the pick-up and drop-off times', () => {
    expect(missingFields(booking({}))).toEqual(['pick-up time', 'drop-off time']);
    expect(missingFields(booking({ start: '2027-05-14T12:00' }))).toEqual(['drop-off time']);
    expect(missingFields(booking({ start: '2027-05-14T12:00', end: '2027-05-16T18:00' }))).toEqual(
      [],
    );
  });
});

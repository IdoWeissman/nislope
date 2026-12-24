import { describe, expect, it } from 'vitest';
import type { BookingSegment, PartOfDay } from '../src/generated/prisma/client.js';
import type { BookingModel } from '../src/graphql/models.js';
import { composeItinerary, type PlanLike } from '../src/itinerary/index.js';
import { localToInstant } from '../src/lib/time.js';
import order from './fixtures/itinerary-order.fixture.json' with { type: 'json' };

const TZ = 'Europe/Lisbon';
const D1 = '2027-05-14';
const D2 = '2027-05-15';
const D3 = '2027-05-16';
const TRIP = {
  timeZone: TZ,
  startDate: new Date(`${D1}T00:00:00Z`),
  endDate: new Date(`${D3}T00:00:00Z`),
};
const days = [D1, D2, D3].map((d) => ({ id: d, date: new Date(`${d}T00:00:00Z`) }));

function booking(over: Partial<BookingModel> & { start?: string; end?: string; zone?: string }) {
  const { start, end, zone, ...rest } = over;
  const z = zone ?? rest.timeZone ?? TZ;
  return {
    id: rest.title ?? 'b',
    tripId: 't',
    createdById: 'u',
    type: 'OTHER',
    status: 'CONFIRMED',
    source: 'MANUAL',
    title: 'Booking',
    provider: null,
    confirmationCode: null,
    bookingUrl: null,
    startsAt: start ? localToInstant(start, z) : null,
    endsAt: end ? localToInstant(end, z) : null,
    timeZone: null,
    location: null,
    address: null,
    price: null,
    currency: null,
    travellers: null,
    notes: null,
    details: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    segments: [],
    ...rest,
  } as BookingModel;
}

function leg(depart: string, departTz: string, arrive: string, arriveTz: string, n = 'TP1') {
  return {
    number: n,
    fromCode: 'AAA',
    toCode: 'BBB',
    departsAt: localToInstant(depart, departTz),
    departTz,
    arrivesAt: localToInstant(arrive, arriveTz),
    arriveTz,
  } as BookingSegment;
}

let seq = 0;
function plan(title: string, day: string, startTime: string | null, over: Partial<PlanLike> = {}) {
  return {
    id: over.id ?? `${title}-${seq++}`,
    dayId: day,
    status: 'SCHEDULED',
    position: seq,
    startTime,
    title,
    location: null,
    ...over,
  } as PlanLike;
}

const compose = (bookings: BookingModel[], plans: PlanLike[] = []) =>
  composeItinerary({ trip: TRIP, days, bookings, plans });
const rows = (it: ReturnType<typeof compose>, day: string) =>
  it
    .day(day)!
    .entries.map((e) => `${e.time ?? '--'} ${e.kind} ${e.booking?.title ?? e.plan?.title}`);

describe('composeItinerary: placement', () => {
  it('places a booking on its day in its own zone, not the trip zone', () => {
    // 23:30 in New York on the 14th is the 15th in Lisbon.
    const show = booking({ title: 'Broadway', start: `${D1}T23:30`, timeZone: 'America/New_York' });
    const it = compose([show]);
    expect(rows(it, D1)).toEqual(['23:30 BOOKING Broadway']);
    expect(rows(it, D2)).toEqual([]);
  });

  it('shows each flight leg once, on its departure day, in the departure zone', () => {
    const flight = booking({
      type: 'FLIGHT',
      title: 'TAP',
      start: `${D1}T22:00`,
      segments: [
        leg(`${D1}T22:00`, 'America/New_York', `${D2}T10:00`, TZ, 'TP1'),
        leg(`${D2}T12:00`, TZ, `${D2}T14:00`, 'Europe/Rome', 'TP2'),
      ],
    });
    const it = compose([flight]);
    expect(it.day(D1)!.entries.map((e) => [e.time, e.segment?.number])).toEqual([['22:00', 'TP1']]);
    // The arrival of TP1 on the 15th is not an entry; only TP2's departure is.
    expect(it.day(D2)!.entries.map((e) => [e.time, e.segment?.number])).toEqual([['12:00', 'TP2']]);
  });

  it('gives a stay check-in and check-out entries and a stay night for each covered day', () => {
    const stay = booking({ type: 'STAY', title: 'Casa', start: `${D1}T15:00`, end: `${D3}T11:00` });
    const it = compose([stay]);
    expect(rows(it, D1)).toEqual(['15:00 CHECK_IN Casa']);
    expect(rows(it, D2)).toEqual([]);
    expect(rows(it, D3)).toEqual(['11:00 CHECK_OUT Casa']);
    expect(it.days.map((d) => d.stay && [d.stay.night, d.stay.nights, d.stay.isCheckOut])).toEqual([
      [1, 2, false],
      [2, 2, false],
      [0, 2, true],
    ]);
  });

  it('gives a car rental pick-up and return entries and a rental day for each day in between', () => {
    const car = booking({
      type: 'CAR_RENTAL',
      title: 'Car rental · Hertz',
      start: `${D1}T12:00`,
      end: `${D3}T18:00`,
    });
    const it = compose([car]);
    expect(rows(it, D1)).toEqual(['12:00 PICK_UP Car rental · Hertz']);
    expect(rows(it, D2)).toEqual([]);
    expect(rows(it, D3)).toEqual(['18:00 DROP_OFF Car rental · Hertz']);
    expect(
      it.days.map(
        (d) =>
          d.carRental && [
            d.carRental.day,
            d.carRental.days,
            d.carRental.isPickUp,
            d.carRental.isDropOff,
          ],
      ),
    ).toEqual([
      [1, 3, true, false],
      [2, 3, false, false],
      [3, 3, false, true],
    ]);
    expect(it.days.map((d) => d.stay)).toEqual([null, null, null]);
  });

  it('places the car rental in its own zone, and leaves days without a car empty', () => {
    // Returned at 23:30 in New York on the 14th: the 15th in Lisbon, but the 14th where it happens.
    const car = booking({
      type: 'CAR_RENTAL',
      title: 'Car',
      start: `${D1}T09:00`,
      end: `${D1}T23:30`,
      timeZone: 'America/New_York',
    });
    const it = compose([car]);
    expect(rows(it, D1)).toEqual(['09:00 PICK_UP Car', '23:30 DROP_OFF Car']);
    expect(it.days.map((d) => d.carRental?.days ?? null)).toEqual([1, null, null]);
  });

  it('leaves cancelled bookings off the itinerary', () => {
    const it = compose([
      booking({ title: 'Fado', start: `${D1}T20:00`, status: 'CANCELLED' }),
      booking({
        type: 'STAY',
        title: 'Old',
        start: `${D1}T15:00`,
        end: `${D2}T11:00`,
        status: 'CANCELLED',
      }),
    ]);
    expect(it.days.flatMap((d) => d.entries)).toEqual([]);
    expect(it.days.map((d) => d.stay)).toEqual([null, null, null]);
  });

  it('places only scheduled plans with a day', () => {
    const it = compose(
      [],
      [
        plan('Idea', D1, null, { status: 'PROPOSED' }),
        plan('Loose', D1, null, { dayId: null }),
        plan('Museum', D1, '10:00'),
      ],
    );
    expect(rows(it, D1)).toEqual(['10:00 PLAN Museum']);
  });
});

describe('composeItinerary: pairing a plan with its booking', () => {
  const stay = booking({
    type: 'STAY',
    title: 'Casa do Largo, Alfama',
    start: `${D1}T14:00`,
    address: 'Rua dos Remédios 42, Lisbon',
  });
  const dinner = booking({
    type: 'DINING',
    title: 'Taberna da Rua',
    start: `${D1}T19:30`,
    location: 'Alfama',
  });

  it('pairs a plan that names the booking at the same time, and shows it once', () => {
    const p = plan('Dinner at Taberna da Rua', D1, '19:30');
    const it = compose([stay, dinner], [p]);
    expect(rows(it, D1)).toEqual([
      '14:00 CHECK_IN Casa do Largo, Alfama',
      '19:30 BOOKING Taberna da Rua',
    ]);
    expect(it.day(D1)!.entries[1]!.plan?.id).toBe(p.id);
    expect(it.bookingOf(p.id)?.id).toBe(dinner.id);
  });

  it('pairs a check-in plan with the stay, and a plan at the stay address at the exact time', () => {
    const checkIn = plan('Check in · Alfama apartment', D1, '14:00');
    const bags = plan('Drop the bags', D1, '14:00', { location: 'Rua dos Remédios' });
    expect(compose([stay], [checkIn]).bookingOf(checkIn.id)?.id).toBe(stay.id);
    expect(compose([stay], [bags]).bookingOf(bags.id)?.id).toBe(stay.id);
  });

  it('matches names without accents or punctuation', () => {
    const b = booking({ title: 'Pastéis de Belém!', start: `${D1}T09:00` });
    const p = plan('pasteis de belem', D1, '09:00');
    expect(compose([b], [p]).bookingOf(p.id)?.id).toBe(b.id);
  });

  it('does not pair a different time, a different day, a shared neighbourhood or a cancelled booking', () => {
    const cancelled = booking({ title: 'Fado night', start: `${D1}T20:00`, status: 'CANCELLED' });
    const plans = [
      plan('Taberna da Rua', D1, '13:00'),
      plan('Taberna da Rua', D2, '19:30'),
      plan('Walk around', D1, null, { location: 'Alfama' }),
      plan('Fado night', D1, '20:00'),
    ];
    const it = compose([stay, dinner, cancelled], plans);
    for (const p of plans) expect(it.bookingOf(p.id)).toBeNull();
  });

  it('pairs a booking with one plan only; a second matching plan stays its own entry', () => {
    const a = plan('Taberna da Rua', D1, '19:30');
    const b = plan('Taberna da Rua again', D1, '19:30');
    const it = compose([dinner], [a, b]);
    expect(it.bookingOf(a.id)?.id).toBe(dinner.id);
    expect(it.bookingOf(b.id)).toBeNull();
    expect(rows(it, D1)).toEqual([
      '19:30 BOOKING Taberna da Rua',
      '19:30 PLAN Taberna da Rua again',
    ]);
  });

  it('pairs on the leg departing that day, in the leg zone', () => {
    const flight = booking({
      type: 'FLIGHT',
      title: 'TAP TP1',
      start: `${D1}T22:00`,
      segments: [leg(`${D1}T22:00`, 'America/New_York', `${D2}T10:00`, TZ)],
    });
    const p = plan('Flight TAP TP1', D1, '22:00');
    expect(compose([flight], [p]).bookingOf(p.id)?.id).toBe(flight.id);
  });
});

describe('composeItinerary: order (shared fixture with the web)', () => {
  for (const c of order.cases) {
    it(c.name, () => {
      // An untimed booking has no day on the server, so those items are web-only.
      const items = c.items.filter((i) => i.kind === 'plan' || i.time);
      const bookings = items
        .filter((i) => i.kind === 'booking')
        .map((i) => booking({ title: i.id, start: `${D1}T${i.time}` }));
      const plans = items
        .filter((i) => i.kind === 'plan')
        .map((i, n) =>
          plan(i.id, D1, i.time, {
            id: i.id,
            position: n,
            partOfDay: (i as { part?: PartOfDay }).part ?? null,
          }),
        );
      const got = compose(bookings, plans)
        .day(D1)!
        .entries.map((e) => e.booking?.title ?? e.plan!.id);
      expect(got).toEqual(c.expected.filter((id) => items.some((i) => i.id === id)));
    });
  }
});

describe('composeItinerary: bookings outside the trip dates', () => {
  const titles = (list: BookingModel[]) => list.map((b) => b.title);

  it('calls a booking up to 2 days outside a near miss, and fits the dates to it', () => {
    // The evening flight before the trip, and a tour 2 days after it ends.
    const it = compose([
      booking({ title: 'Flight in', start: '2027-05-13T20:00' }),
      booking({ title: 'Tour', start: '2027-05-18T10:00' }),
      booking({ title: 'Dinner', start: `${D2}T20:00` }),
    ]);
    expect(titles(it.nearMiss)).toEqual(['Flight in', 'Tour']);
    expect(it.outside).toEqual([]);
    expect(it.datesToFit).toEqual({ startDate: '2027-05-13', endDate: '2027-05-18' });
  });

  it('lists a booking more than 2 days outside apart, and does not stretch the dates for it', () => {
    const it = compose([
      booking({ title: 'Next summer', start: '2027-08-01T10:00' }),
      booking({ title: 'Flight in', start: '2027-05-13T20:00' }),
    ]);
    expect(titles(it.outside)).toEqual(['Next summer']);
    expect(titles(it.nearMiss)).toEqual(['Flight in']);
    expect(it.datesToFit).toEqual({ startDate: '2027-05-13', endDate: D3 });
  });

  it('judges a booking by its farthest day: a leg, or a stay check-out', () => {
    const roundTrip = booking({
      title: 'Round trip',
      type: 'FLIGHT',
      segments: [
        leg(`${D1}T06:00`, TZ, `${D1}T09:00`, TZ),
        leg('2027-05-25T18:00', TZ, '2027-05-25T22:00', TZ, 'TP2'),
      ],
    });
    const stay = booking({
      title: 'Hotel',
      type: 'STAY',
      start: `${D2}T15:00`,
      end: '2027-05-17T11:00',
    });
    const it = compose([roundTrip, stay]);
    expect(titles(it.outside)).toEqual(['Round trip']);
    expect(titles(it.nearMiss)).toEqual(['Hotel']);
    expect(it.datesToFit).toEqual({ startDate: D1, endDate: '2027-05-17' });
  });

  it('reads the day in the zone the booking happens in, and skips cancelled and untimed bookings', () => {
    // 01:00 on the 17th in Lisbon is still the 16th in New York: inside the trip.
    const it = compose([
      booking({
        title: 'Late call',
        start: '2027-05-16T20:00',
        zone: 'America/New_York',
        timeZone: 'America/New_York',
      }),
      booking({ title: 'Gone', start: '2027-07-01T10:00', status: 'CANCELLED' }),
      booking({ title: 'No time' }),
    ]);
    expect(it.nearMiss).toEqual([]);
    expect(it.outside).toEqual([]);
    expect(it.datesToFit).toBeNull();
  });
});

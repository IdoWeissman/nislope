import { describe, expect, it } from 'vitest';
import { dayStrips } from './dayStrips';

const stay = (over: object = {}) => ({
  night: 3,
  nights: 5,
  isCheckIn: false,
  isCheckOut: false,
  booking: { id: 's1', title: 'Casa do Largo, Alfama' },
  ...over,
});
const car = (over: object = {}) => ({
  day: 2,
  days: 3,
  isPickUp: false,
  isDropOff: false,
  booking: { id: 'c1', title: 'Car rental · Drive Example', endLocal: '2026-12-13T14:00' },
  ...over,
});

describe('dayStrips', () => {
  it('says which night and which car day it is, stay first', () => {
    expect(dayStrips({ stay: stay(), carRental: car() })).toEqual([
      {
        bookingId: 's1',
        code: 'STAY',
        text: 'Night 3 of 5 · Casa do Largo, Alfama',
        label: 'Stay: Night 3 of 5 · Casa do Largo, Alfama',
      },
      {
        bookingId: 'c1',
        code: 'CAR',
        text: 'Day 2 of 3 · Car rental · Drive Example · return Sun, Dec 13',
        label: 'Rental car: Day 2 of 3 · Car rental · Drive Example · return Sun, Dec 13',
      },
    ]);
  });

  it('leaves the ends to the timetable rows', () => {
    expect(
      dayStrips({ stay: stay({ isCheckIn: true }), carRental: car({ isPickUp: true }) }),
    ).toEqual([]);
    expect(
      dayStrips({ stay: stay({ isCheckOut: true }), carRental: car({ isDropOff: true }) }),
    ).toEqual([]);
    expect(dayStrips({ stay: null, carRental: null })).toEqual([]);
    expect(dayStrips(undefined)).toEqual([]);
  });
});

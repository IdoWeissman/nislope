import { describe, expect, it } from 'vitest';
import {
  CarRentalInputError,
  cleanCarRental,
  DB_NULL,
  nextDetails,
  readCarRental,
} from '../src/bookings/carRental.js';
import { draftsFromAi } from '../src/bookings/parse/ai.js';
import { withProvenance } from '../src/bookings/parse/types.js';

const car = cleanCarRental({
  car: '  Renault Clio or similar ',
  gearbox: 'MANUAL',
  driverIds: ['u1', 'u2', 'u1'],
  fuelPolicy: 'Full to full',
  dropOffLocation: '',
});

describe('car rental details', () => {
  it('trims text, drops empties and repeated drivers', () => {
    expect(car).toEqual({
      dropOffLocation: null,
      dropOffAddress: null,
      car: 'Renault Clio or similar',
      gearbox: 'MANUAL',
      driverIds: ['u1', 'u2'],
      fuelPolicy: 'Full to full',
      insurance: null,
      pickUpInstructions: null,
    });
  });

  it('refuses text that is too long and too many drivers', () => {
    expect(() => cleanCarRental({ car: 'x'.repeat(121) })).toThrow(CarRentalInputError);
    expect(() => cleanCarRental({ driverIds: [...'abcdefghi'] })).toThrow(/at most 8 drivers/);
  });

  it('stores car details under details.carRental and keeps other keys', () => {
    expect(nextDetails({ seats: '12A' }, 'CAR_RENTAL', car)).toEqual({
      seats: '12A',
      carRental: car,
    });
    expect(readCarRental({ carRental: car } as never)).toEqual(car);
  });

  it('leaves saved details alone when the input has none, and clears them for other types', () => {
    const saved = { carRental: car } as never;
    expect(nextDetails(saved, 'CAR_RENTAL', undefined)).toBeUndefined();
    expect(nextDetails(saved, 'TRANSPORT', undefined)).toBe(DB_NULL);
    expect(nextDetails(null, 'TRANSPORT', undefined)).toBeUndefined();
    // Emptying every field removes the car details.
    expect(nextDetails(saved, 'CAR_RENTAL', cleanCarRental({}))).toBe(DB_NULL);
  });

  it('reads nothing from details that are not car details', () => {
    expect(readCarRental(null)).toBeNull();
    expect(readCarRental({ carRental: 'nope' } as never)).toBeNull();
    expect(
      readCarRental({ carRental: { gearbox: 'TRIPTRONIC', driverIds: [1] } } as never),
    ).toBeNull();
  });

  it('marks car fields read from a file one by one', () => {
    const d = withProvenance({
      type: 'CAR_RENTAL',
      title: 'Car rental',
      segments: [],
      carRental: { car: 'Fiat 500', drivers: ['Dana'], fuelPolicy: null },
    });
    expect(d.fromSource).toEqual(['title', 'carRental.car', 'carRental.drivers']);
    expect(
      withProvenance({ type: 'CAR_RENTAL', title: 'x', segments: [], carRental: { drivers: [] } })
        .carRental,
    ).toBeNull();
  });
});

describe('car details from the AI reader', () => {
  const answer = (carRental: object, type = 'CAR_RENTAL') => ({
    bookings: [
      {
        type,
        title: 'Car rental · Lusa Drive Example',
        startLocal: '2026-12-11T09:30',
        endLocal: '2026-12-13T14:30',
        segments: [],
        carRental,
      },
    ],
  });
  const doc = 'Main driver Dana Levi\nAdditional driver Noa Cohen\nGearbox Manual';

  it('keeps the car details of a car rental, with drivers the document names', () => {
    const [d] = draftsFromAi(
      answer({
        car: 'Renault Clio or similar',
        gearbox: 'MANUAL',
        drivers: ['Dana Levi', ' Noa Cohen '],
        fuelPolicy: '',
        insurance: 'CDW included',
      }),
      doc,
    );
    expect(d!.carRental).toMatchObject({
      car: 'Renault Clio or similar',
      gearbox: 'MANUAL',
      drivers: ['Dana Levi', 'Noa Cohen'],
      fuelPolicy: null,
      insurance: 'CDW included',
    });
    expect(d!.toCheck).not.toContain('carRental.drivers');
  });

  it('asks to check a driver the document does not name, and ignores car details elsewhere', () => {
    const [d] = draftsFromAi(
      answer({ drivers: ['Dana Levi', 'Yoav Ben-Ami'], gearbox: 'CVT' }),
      doc,
    );
    expect(d!.toCheck).toContain('carRental.drivers');
    expect(d!.carRental?.gearbox ?? null).toBeNull();
    const [t] = draftsFromAi(answer({ car: 'Minivan', drivers: [] }, 'TRANSPORT'), doc);
    expect(t!.carRental).toBeNull();
  });
});

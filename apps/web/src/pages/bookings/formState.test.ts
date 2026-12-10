import { describe, expect, it } from 'vitest';
import { formStateFrom, matchDrivers, toBookingInput } from './formState';

const people = [
  { id: 'u1', name: 'Ido Weiss' },
  { id: 'u2', name: 'Maya Cohen' },
  { id: 'u3', name: 'Maya Levi' },
  { id: 'u4', name: 'Noa Bar' },
];

describe('car rental form state', () => {
  it('pairs driver names with members by full name, or a first name only one member has', () => {
    expect(
      matchDrivers(['Ido', 'maya cohen', 'Maya', 'Dana Example', 'Ido Weiss'], people),
    ).toEqual({ ids: ['u1', 'u2'], unmatched: ['Maya', 'Dana Example', 'Ido Weiss'] });
  });

  it('reads a draft into the form and sends carRental only for car rentals', () => {
    const f = formStateFrom(
      {
        type: 'CAR_RENTAL',
        title: 'Car rental',
        carRental: { car: 'Clio', gearbox: 'MANUAL', drivers: ['Noa', 'Ido'] },
      },
      'EUR',
      people,
    );
    expect(f.car).toMatchObject({ car: 'Clio', gearbox: 'MANUAL', driverIds: ['u4', 'u1'] });
    expect(toBookingInput(f).carRental).toEqual({
      car: 'Clio',
      gearbox: 'MANUAL',
      driverIds: ['u4', 'u1'],
      fuelPolicy: null,
      insurance: null,
      pickUpInstructions: null,
      dropOffLocation: null,
      dropOffAddress: null,
    });
    expect(toBookingInput({ ...f, type: 'STAY' }).carRental).toBeNull();
  });

  it('keeps saved drivers as they are, by id', () => {
    const f = formStateFrom(
      {
        type: 'CAR_RENTAL',
        title: 'Car rental',
        carRental: { drivers: [{ id: 'u3', name: 'Maya Levi' }] },
      },
      'EUR',
      people,
    );
    expect(f.car.driverIds).toEqual(['u3']);
    expect(f.car.unmatchedDrivers).toEqual([]);
  });
});

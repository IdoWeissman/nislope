import { describe, expect, it } from 'vitest';
import { draftsFromJsonLd } from '../src/bookings/parse/schemaOrg.js';
import {
  draftFromText,
  findPickUpLabelled,
  findTravellers,
  guessType,
  pickUpPlace,
  carRentalDetails,
  dropOffPlace,
} from '../src/bookings/parse/text.js';

const ld = (data: object) =>
  `<html><head><script type="application/ld+json">${JSON.stringify(data)}</script></head></html>`;

describe('car rentals in the importer', () => {
  it('reads a schema.org rental car reservation as a car rental', () => {
    const [d] = draftsFromJsonLd(
      ld({
        '@context': 'http://schema.org',
        '@type': 'RentalCarReservation',
        reservationNumber: 'CR-7741-ZZ',
        pickupTime: '2026-11-17T12:00:00+01:00',
        dropoffTime: '2026-11-19T18:00:00+01:00',
        pickupLocation: {
          '@type': 'Place',
          name: 'Rome Fiumicino Airport',
          address: {
            '@type': 'PostalAddress',
            streetAddress: 'Via dell’Aeroporto',
            addressLocality: 'Fiumicino',
          },
        },
        reservationFor: {
          '@type': 'RentalCar',
          name: 'Fiat 500',
          rentalCompany: { '@type': 'Organization', name: 'Drive Example' },
        },
      }),
    );
    expect(d).toMatchObject({
      type: 'CAR_RENTAL',
      title: 'Car rental · Drive Example',
      confirmationCode: 'CR-7741-ZZ',
      startLocal: '2026-11-17T12:00',
      endLocal: '2026-11-19T18:00',
      location: 'Rome Fiumicino Airport',
      segments: [],
    });
  });

  it('tells a car rental from a shuttle that also has a pick-up and a drop-off', () => {
    expect(
      guessType('Your car rental is confirmed\nPick-up: Rome Airport\nDrop-off: Rome Airport'),
    ).toBe('CAR_RENTAL');
    expect(guessType('השכרת רכב אושרה\nאיסוף הרכב: נמל התעופה')).toBe('CAR_RENTAL');
    expect(
      guessType('Your airport transfer\nPick-up: Rossio Square\nDrop-off: Lisbon Airport'),
    ).toBe('TRANSPORT');
    expect(guessType('Train tickets\nPlatform 4')).toBe('TRANSPORT');
  });

  it('finds the pick-up place, not the date after it', () => {
    expect(pickUpPlace('Pick-up: Rome Fiumicino Airport (FCO), Tue 17 Nov 2026 12:00')).toBe(
      'Rome Fiumicino Airport (FCO)',
    );
    expect(pickUpPlace('Pick-up location: Lisbon Oriente Station at 09:30')).toBe(
      'Lisbon Oriente Station',
    );
    expect(pickUpPlace('Pick-up: 17/11/2026 12:00')).toBeNull();
    expect(pickUpPlace('No pick-up needed')).toBeNull();
  });

  it('titles a plain-text car rental after the company, with pick-up and drop-off times', () => {
    const d = draftFromText(
      [
        'Confirmation number: CR-7741-ZZ',
        'Pick-up: Rome Fiumicino Airport (FCO), Tue 17 Nov 2026 12:00',
        'Drop-off: Rome Fiumicino Airport (FCO), Thu 19 Nov 2026 18:00',
      ].join('\n'),
      {
        subject: 'Your car rental is confirmed',
        sender: { name: 'Drive Example', address: 'r@drive-example.test' },
      },
    );
    expect(d).toMatchObject({
      type: 'CAR_RENTAL',
      title: 'Car rental · Drive Example',
      startLocal: '2026-11-17T12:00',
      endLocal: '2026-11-19T18:00',
      location: 'Rome Fiumicino Airport (FCO)',
    });
  });

  it('reads a voucher laid out as a table, with labels but no colons', () => {
    const text = [
      'Confirmation number LDX-48213',
      'Booked on 1 December 2026',
      'Passengers 4',
      'Pick-up and drop-off',
      'Pick-up Lisbon Airport (LIS), Terminal 1, Friday, 11 December 2026 at 09:30',
      'Pick-up address Alameda das Comunidades Portuguesas, 1700-111 Lisbon',
      'Drop-off Lisbon Airport (LIS), Terminal 1, Sunday, 13 December 2026 at 14:30',
      'Car rental · Total price EUR 158.40',
    ].join('\n');
    // The pick-up line sets the start, not the booking date above it.
    expect(findPickUpLabelled(text)).toBe('2026-12-11T09:30');
    expect(pickUpPlace(text)).toBe('Lisbon Airport (LIS), Terminal 1');
    expect(findTravellers(text)).toBe(4);
    expect(draftFromText(text)).toMatchObject({
      type: 'CAR_RENTAL',
      startLocal: '2026-12-11T09:30',
      endLocal: '2026-12-13T14:30',
      location: 'Lisbon Airport (LIS), Terminal 1',
      address: 'Alameda das Comunidades Portuguesas, 1700-111 Lisbon',
      travellers: 4,
    });
  });

  it('takes no place from a heading or a sentence without a time', () => {
    expect(pickUpPlace('Pick-up and drop-off\nPick-up is at the desk')).toBeNull();
  });
});

describe('car details in the importer', () => {
  it('reads the car, gearbox, drivers, fuel, insurance and pick-up instructions', () => {
    const c = carRentalDetails(
      [
        'Car rental confirmation',
        'Pick-up: Lisbon Airport (LIS), Fri 11 Dec 2026 09:30',
        'Return: Lisbon Airport (LIS), Sun 13 Dec 2026 14:30',
        'Car: Renault Clio or similar',
        'Transmission: Manual',
        'Main driver: Ido Example',
        'Additional driver: Maya Example',
        'Fuel policy: Full to full',
        'Insurance and payment',
        'Insurance: Collision damage waiver included',
        'Pick-up instructions',
        'Follow the "Car rental" signs after baggage claim.',
        'Bring your driving licence.',
      ].join('\n'),
    );
    expect(c).toMatchObject({
      car: 'Renault Clio or similar',
      gearbox: 'MANUAL',
      drivers: ['Ido Example', 'Maya Example'],
      fuelPolicy: 'Full to full',
      insurance: 'Collision damage waiver included',
      pickUpInstructions:
        'Follow the "Car rental" signs after baggage claim. Bring your driving licence.',
      dropOffLocation: null,
      dropOffAddress: null,
    });
  });

  it('keeps the drop-off place only when it differs from the pick-up', () => {
    expect(dropOffPlace('Drop-off: Porto Airport (OPO), Sun 13 Dec 2026 14:30')).toBe(
      'Porto Airport (OPO)',
    );
    const c = carRentalDetails(
      'Pick-up: Lisbon Airport (LIS), 11 Dec 2026 09:30\nDrop-off: Porto Airport (OPO), 13 Dec 2026 14:30\nAutomatic transmission',
    );
    expect(c.dropOffLocation).toBe('Porto Airport (OPO)');
    expect(c.gearbox).toBe('AUTOMATIC');
    expect(c.car).toBeNull();
  });

  it('reads the car, driver and another drop-off from schema.org', () => {
    const [d] = draftsFromJsonLd(
      ld({
        '@context': 'http://schema.org',
        '@type': 'RentalCarReservation',
        reservationNumber: 'CR-1',
        underName: { '@type': 'Person', name: 'Maya Example' },
        pickupTime: '2026-11-17T12:00:00+01:00',
        dropoffTime: '2026-11-19T18:00:00+01:00',
        pickupLocation: { '@type': 'Place', name: 'Rome Fiumicino Airport' },
        dropoffLocation: { '@type': 'Place', name: 'Rome Termini Station' },
        reservationFor: {
          '@type': 'RentalCar',
          brand: { '@type': 'Brand', name: 'Fiat' },
          model: '500',
          rentalCompany: { '@type': 'Organization', name: 'Drive Example' },
        },
      }),
    );
    expect(d?.carRental).toMatchObject({
      car: 'Fiat 500',
      drivers: ['Maya Example'],
      dropOffLocation: 'Rome Termini Station',
    });
  });
});

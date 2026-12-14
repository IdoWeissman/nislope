import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config.js';
import { demoPlaces, openAt, weekdayLines } from '../src/places/demo.js';
import { isGooglePlaceId } from '../src/places/google.js';
import { placesFromEnv } from '../src/places/service.js';

const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', JWT_SECRET: 'x'.repeat(32) };

describe('demo places (PLACES_DRIVER=demo)', () => {
  it('serves fixed details for its places, open or closed by Lisbon time', async () => {
    // Tuesday 10:00 in Lisbon (UTC+0 in December)
    const places = demoPlaces(() => new Date('2026-12-15T10:00:00Z'));
    const pena = await places.details('demo_pena_palace');
    expect(pena).toMatchObject({ name: 'Pena Palace', rating: 4.6, openNow: true });
    expect(pena?.openingHours[0]).toBe('Monday: 9:30 AM – 6:30 PM');
    const fado = await places.details('demo_casa_da_saudade');
    expect(fado?.openNow).toBe(false);
    expect(fado?.openingHours[0]).toBe('Monday: Closed');
    expect(await places.details('ChIJunknownPlace123')).toBeNull();
    expect(await places.location('demo_jeronimos')).toEqual({ lat: 38.6979, lng: -9.2068 });
  });

  it('uses ids the API accepts as place ids', async () => {
    const found = await demoPlaces().search('Pena Palace, Sintra');
    expect(found.map((p) => p.googlePlaceId)).toEqual(['demo_pena_palace']);
    expect(isGooglePlaceId(found[0]!.googlePlaceId)).toBe(true);
  });

  it('writes no hours for a place without any', () => {
    expect(weekdayLines([])).toEqual([]);
    expect(openAt([], new Date())).toBeNull();
  });

  it('is chosen by the driver setting and refused in production', () => {
    expect(placesFromEnv(loadEnv({ ...base, PLACES_DRIVER: 'demo' }))).not.toBeNull();
    expect(placesFromEnv(loadEnv(base))).toBeNull();
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', PLACES_DRIVER: 'demo' })).toThrow(
      /not production/,
    );
  });
});

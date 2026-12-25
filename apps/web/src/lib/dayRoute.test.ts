import { describe, expect, it } from 'vitest';
import { bookingStop, dayRoute, legRoute, MAX_STOPS, planStop, type RoutePoint } from './dayRoute';

const at = (id: string, lat: number, lng = -9.13): RoutePoint => ({
  title: id,
  place: { lat, lng, googlePlaceId: id },
});
const typed = (text: string): RoutePoint => ({ title: text, text });
const stay = { isCheckIn: false, isCheckOut: false, title: 'Home', place: at('home', 38.71).place };
const q = (url: string) => Object.fromEntries(new URL(url).searchParams);
const base = { stay, fromHere: false, getAround: 'WALK_TRANSIT', maxStops: MAX_STOPS };

describe('dayRoute', () => {
  it('goes from the stay through the stops in order and back', () => {
    const r = dayRoute({ ...base, stops: [at('a', 38.711), at('b', 38.712)] })!;
    expect(r.stops).toBe(2);
    expect(r.parts).toHaveLength(1);
    expect(q(r.parts[0]!.url)).toEqual({
      api: '1',
      origin: '38.71,-9.13',
      origin_place_id: 'home',
      waypoints: '38.711,-9.13|38.712,-9.13',
      waypoint_place_ids: 'a|b',
      destination: '38.71,-9.13',
      destination_place_id: 'home',
      travelmode: 'walking',
    });
  });

  it('starts from the phone today', () => {
    const r = dayRoute({ ...base, fromHere: true, stops: [at('a', 38.711), at('b', 38.712)] })!;
    expect(q(r.parts[0]!.url)).not.toHaveProperty('origin');
    expect(q(r.parts[0]!.url).destination_place_id).toBe('home');
    // the way to the first stop may be long
    expect(q(r.parts[0]!.url)).not.toHaveProperty('travelmode');
  });

  it('does not start at a stay before check-in, or return to one after check-out', () => {
    const stops = [at('a', 38.711), at('b', 38.712)];
    const arriving = dayRoute({ ...base, stay: { ...stay, isCheckIn: true }, stops })!;
    expect(q(arriving.parts[0]!.url)).toMatchObject({
      origin_place_id: 'a',
      waypoint_place_ids: 'b',
      destination_place_id: 'home',
    });
    const leaving = dayRoute({ ...base, stay: { ...stay, isCheckOut: true }, stops })!;
    expect(q(leaving.parts[0]!.url)).toMatchObject({
      origin_place_id: 'home',
      waypoint_place_ids: 'a',
      destination_place_id: 'b',
    });
  });

  it('uses typed locations, says what it left out, and never misaligns place ids', () => {
    const r = dayRoute({
      ...base,
      stops: [at('a', 38.711), typed('Belém → Cascais'), typed(' '), at('b', 38.712)],
    })!;
    expect(r).toMatchObject({ stops: 3, withoutPlace: 1 });
    expect(q(r.parts[0]!.url).waypoints).toBe('38.711,-9.13|Belém → Cascais|38.712,-9.13');
    expect(q(r.parts[0]!.url)).not.toHaveProperty('waypoint_place_ids');
    // how far a typed place is, nobody knows: Google picks the way
    expect(q(r.parts[0]!.url)).not.toHaveProperty('travelmode');
  });

  it('counts the same place twice in a row once, and needs two stops', () => {
    expect(dayRoute({ ...base, stops: [typed('Sintra'), typed('Sintra')] })).toBeNull();
    expect(dayRoute({ ...base, stops: [at('a', 38.711)] })).toBeNull();
  });

  it('drives when the group drives, and leaves long hops to Google', () => {
    const stops = [at('a', 38.711), at('far', 38.79)];
    expect(q(dayRoute({ ...base, stops })!.parts[0]!.url)).not.toHaveProperty('travelmode');
    expect(q(dayRoute({ ...base, getAround: 'DRIVE', stops })!.parts[0]!.url).travelmode).toBe(
      'driving',
    );
  });

  it('splits a day with more stops than Maps takes; each part starts where the last ended', () => {
    const stops = [1, 2, 3, 4, 5].map((n) => at(`s${n}`, 38.71 + n / 1000));
    const { parts } = dayRoute({ ...base, maxStops: 4, stops })!;
    expect(parts.map((p) => p.to)).toEqual(['s4', 'Home']);
    expect(q(parts[0]!.url).waypoint_place_ids).toBe('s1|s2|s3');
    expect(q(parts[1]!.url)).toMatchObject({ origin_place_id: 's4', waypoint_place_ids: 's5' });
  });

  it('splits when the link would be too long for Google Maps', () => {
    const stops = [1, 2, 3, 4].map((n) => typed(`${n} ${'רחוב '.repeat(20)}`));
    const { parts } = dayRoute({ ...base, stops })!;
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.url.length <= 2048)).toBe(true);
    expect(parts.at(-1)!.to).toBe('Home');
  });
});

it('opens one leg the way the day plan says to go', () => {
  const url = legRoute(at('a', 1).place!, at('b', 2).place!, 'TRANSIT');
  expect(q(url)).toMatchObject({
    origin_place_id: 'a',
    destination_place_id: 'b',
    travelmode: 'transit',
  });
});

it('a flight or a ride with legs is no stop', () => {
  const b = { title: 'x', type: 'EVENT', location: 'Bairro Alto', address: 'Rua 1' };
  expect(bookingStop(b, false)?.text).toBe('Bairro Alto, Rua 1');
  expect(bookingStop(b, true)).toBeNull();
  expect(bookingStop({ ...b, type: 'FLIGHT' }, false)).toBeNull();
});

it('a plan falls back to its booking, and one that stands for a ride is no stop', () => {
  const booking = { type: 'EVENT', location: 'Bairro Alto', segments: [], place: null };
  const plan = { title: 'Fado night', location: null, place: null, booking };
  expect(planStop(plan)).toMatchObject({ title: 'Fado night', text: 'Bairro Alto' });
  expect(planStop({ ...plan, location: 'Chiado' })?.text).toBe('Chiado');
  expect(planStop({ ...plan, booking: { ...booking, segments: [{}] } })).toBeNull();
  expect(planStop({ ...plan, booking: null })?.text).toBeUndefined();
});

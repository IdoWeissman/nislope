/**
 * A day's stops as one Google Maps route (rules §2 · 03 Directions for the day), shared with the
 * phone app. Maps URLs: https://developers.google.com/maps/documentation/urls/get-started
 */

export interface RoutePlace {
  lat: number;
  lng: number;
  googlePlaceId?: string | null;
}

/** Somewhere on the route: its real place, else what somebody typed ("Bairro Alto"). */
export interface RoutePoint {
  title: string;
  place?: RoutePlace | null;
  text?: string | null;
}

type MapsMode = 'walking' | 'transit' | 'driving';

/** Stops Google Maps takes in one route, the last one included; fewer in a phone's browser. */
export const MAX_STOPS = 9;
export const MAX_STOPS_PHONE_BROWSER = 4;
/** Longer Maps links are refused. */
const MAX_URL = 2048;
/** As far as people walk without thinking of a bus, in a straight line (the planner's 20 minutes). */
const WALKABLE_METRES = 1230;

const LEG_MODE: Record<'WALK' | 'TRANSIT' | 'DRIVE', MapsMode> = {
  WALK: 'walking',
  TRANSIT: 'transit',
  DRIVE: 'driving',
};

const queryOf = (p: RoutePoint) =>
  p.place ? `${p.place.lat},${p.place.lng}` : (p.text?.trim() ?? '');

/**
 * `from` null: from where the phone is. The place ids make Google name the stops; the coordinates
 * still work alone.
 */
function mapsRoute(from: RoutePoint | null, to: readonly RoutePoint[], mode?: MapsMode): string {
  const last = to.at(-1)!;
  const between = to.slice(0, -1);
  const params: [string, string | null | undefined][] = [
    ['origin', from && queryOf(from)],
    ['origin_place_id', from?.place?.googlePlaceId],
    ['destination', queryOf(last)],
    ['destination_place_id', last.place?.googlePlaceId],
    ['waypoints', between.map((p) => queryOf(p).replaceAll('|', ' ')).join('|')],
    // matched by position, so it's all of them or none
    [
      'waypoint_place_ids',
      between.every((p) => p.place?.googlePlaceId)
        ? between.map((p) => p.place!.googlePlaceId).join('|')
        : null,
    ],
    ['travelmode', mode],
  ];
  const query = params.flatMap(([k, v]) => (v ? [`${k}=${encodeURIComponent(v)}`] : []));
  return `https://www.google.com/maps/dir/?api=1&${query.join('&')}`;
}

/** One travel row's own directions, the way the day plan says to go. */
export const legRoute = (from: RoutePlace, to: RoutePlace, mode: keyof typeof LEG_MODE) =>
  mapsRoute({ title: '', place: from }, [{ title: '', place: to }], LEG_MODE[mode]);

function metresBetween(a: RoutePlace, b: RoutePlace) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * Driving when the group drives, walking when every hop is a short walk. Otherwise Google chooses:
 * it has no public transport for a route with several stops.
 */
function routeMode(points: readonly RoutePoint[], getAround?: string | null): MapsMode | undefined {
  if (getAround === 'DRIVE') return 'driving';
  const walkable = points.every((p, i) => {
    const before = points[i - 1];
    return (
      p.place &&
      (i === 0 || (before?.place && metresBetween(before.place, p.place) <= WALKABLE_METRES))
    );
  });
  return walkable ? 'walking' : undefined;
}

export interface DayRoute {
  /** One link, or several when the day has more stops than Google Maps takes at once. */
  parts: { url: string; to: string }[];
  stops: number;
  /** Stops with neither a place nor a typed location. */
  withoutPlace: number;
}

/**
 * The day's stops, in the order given, as Google Maps links. Null when there are fewer than two:
 * one stop has its own Directions.
 */
export function dayRoute({
  stops,
  stay,
  fromHere,
  getAround,
  maxStops,
}: {
  stops: readonly RoutePoint[];
  /** Where the group sleeps that night; on a check-in day only the end, on a check-out day only the start. */
  stay?: {
    isCheckIn: boolean;
    isCheckOut: boolean;
    title: string;
    place?: RoutePlace | null;
  } | null;
  /** Today: from where the phone is, not from the stay. */
  fromHere: boolean;
  getAround?: string | null;
  maxStops: number;
}): DayRoute | null {
  const known = stops.filter((s) => queryOf(s));
  const different = (list: readonly RoutePoint[]) =>
    list.filter((p, i) => i === 0 || queryOf(p) !== queryOf(list[i - 1]!));
  const visited = different(known);
  if (visited.length < 2) return null;

  const home: RoutePoint[] = stay?.place ? [{ title: stay.title, place: stay.place }] : [];
  const points = different([
    ...(fromHere || stay?.isCheckIn ? [] : home),
    ...visited,
    ...(stay?.isCheckOut ? [] : home),
  ]);
  // how far the first stop is from here, nobody knows
  const mode = fromHere && getAround !== 'DRIVE' ? undefined : routeMode(points, getAround);

  let from = fromHere ? null : points[0]!;
  let rest = fromHere ? points : points.slice(1);
  const parts: DayRoute['parts'] = [];
  while (rest.length) {
    let n = Math.min(maxStops, rest.length);
    while (n > 1 && mapsRoute(from, rest.slice(0, n), mode).length > MAX_URL) n--;
    const to = rest[n - 1]!;
    parts.push({ url: mapsRoute(from, rest.slice(0, n), mode), to: to.title });
    from = to;
    rest = rest.slice(n);
  }
  return { parts, stops: visited.length, withoutPlace: stops.length - known.length };
}

interface RouteBooking {
  type: string;
  location?: string | null;
  address?: string | null;
  place?: RoutePlace | null;
}

/** A plan as a stop, at its booking's place when it has none; null when it stands for a ride. */
export function planStop(plan: {
  title: string;
  location?: string | null;
  place?: RoutePlace | null;
  booking?: (RouteBooking & { segments: readonly unknown[] }) | null;
}): RoutePoint | null {
  const { title, location, place, booking } = plan;
  const booked = booking && bookingStop({ ...booking, title }, booking.segments.length > 0);
  if (booking && !booked) return null;
  return {
    title,
    place: place ?? booked?.place,
    text: location?.trim() || booked?.text,
  };
}

/** A booking as a stop; null for a flight or a train ride, which goes from one place to another. */
export function bookingStop(
  b: RouteBooking & { title: string },
  hasLeg: boolean,
): RoutePoint | null {
  if (hasLeg || b.type === 'FLIGHT') return null;
  return {
    title: b.title,
    place: b.place,
    text: [b.location, b.address].filter(Boolean).join(', '),
  };
}

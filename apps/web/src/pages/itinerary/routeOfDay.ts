import {
  bookingStop,
  dayRoute,
  MAX_STOPS,
  MAX_STOPS_PHONE_BROWSER,
  type DayRoute,
  type RoutePoint,
} from '../../lib/dayRoute';
import type { AgendaState } from '../../lib/bookings';
import type { Day, ItineraryActivity } from './queries';
import type { DayBookingEntry, Entry } from './timeline';

/** Google Maps in a phone's browser takes fewer stops. An iPad calls itself a Mac with touch. */
const maxStopsHere = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    ? MAX_STOPS_PHONE_BROWSER
    : MAX_STOPS;

/**
 * The way through a day for the viewer: the rows it shows, minus what's over and what they're out
 * of (`out` says how many of those). On today it starts from where they are. Null for a day gone by.
 */
export function routeOfDay({
  rows,
  day,
  isToday = false,
  isPast = false,
  byId,
  outIds,
  getAround,
}: {
  /** The day's rows, My plans' hidden ones already gone (`dayRows`). */
  rows: readonly { entry: Entry<DayBookingEntry>; state: AgendaState }[];
  day?: Pick<Day, 'stay'>;
  isToday?: boolean;
  isPast?: boolean;
  byId: ReadonlyMap<string, ItineraryActivity>;
  outIds: ReadonlySet<string>;
  getAround?: string;
}): { route: DayRoute; out: number } | null {
  if (!day || isPast) return null;
  const stops: RoutePoint[] = [];
  let out = 0;
  for (const { entry: e, state } of rows) {
    if (state === 'done') continue;
    if (e.kind === 'booking') {
      // a car's return may be somewhere else than the desk the booking names
      if (e.entry.kind === 'DROP_OFF') continue;
      const stop = bookingStop(e.entry.booking, !!e.entry.segment);
      if (stop) stops.push(stop);
      continue;
    }
    const a = byId.get(e.id);
    if (!a) continue;
    if (outIds.has(a.id)) out++;
    else stops.push({ title: a.title, place: a.place ?? a.booking?.place, text: a.location });
  }
  const { stay } = day;
  const route = dayRoute({
    stops,
    stay: stay && { ...stay, title: stay.booking.title, place: stay.booking.place },
    fromHere: isToday,
    getAround,
    maxStops: maxStopsHere(),
  });
  return route && { route, out };
}

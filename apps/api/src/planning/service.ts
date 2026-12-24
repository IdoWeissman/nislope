import type { Env } from '../config.js';
import type { Activity, Day, Place } from '../generated/prisma/client.js';
import type { Context } from '../graphql/context.js';
import { localDate, localTime, zoneOffsetMinutes } from '../lib/time.js';
import type { PlanInfo, PlacesClient } from '../places/google.js';
import { placedAt } from '../itinerary/partOfDay.js';
import { matchBookingPlace } from '../places/service.js';
import { arrangeDay, hhmm, kindOf, planDay, toMinutes, type DayInput } from './plan.js';
import { textFor } from '../i18n/text.js';
import { googleRoutes, travelMatrix, type Point } from './travel.js';

/** Routes uses the Places server key (with "Routes API" allowed on it). */
export function routesFromEnv(env: Pick<Env, 'GOOGLE_PLACES_API_KEY'>, fetchImpl?: typeof fetch) {
  return env.GOOGLE_PLACES_API_KEY
    ? googleRoutes({ apiKey: env.GOOGLE_PLACES_API_KEY, fetch: fetchImpl })
    : null;
}

/** Hours and type kept in memory for an hour so checking a day twice isn't billed twice. */
const INFO_TTL_MS = 60 * 60 * 1000;
const infoCache = new Map<string, { at: number; value: PlanInfo | null }>();

async function planInfo(places: PlacesClient, googlePlaceId: string) {
  const hit = infoCache.get(googlePlaceId);
  if (hit && Date.now() - hit.at < INFO_TTL_MS) return hit.value;
  try {
    const value = await places.planInfo(googlePlaceId);
    if (infoCache.size > 2000) infoCache.delete(infoCache.keys().next().value!);
    infoCache.set(googlePlaceId, { at: Date.now(), value });
    return value;
  } catch (err) {
    console.warn('Opening hours failed:', err instanceof Error ? err.message.slice(0, 120) : err);
    return null;
  }
}

export function clearPlanInfoCache() {
  infoCache.clear();
}

/** The flight margins the reminders use: 90 min from landing to the city, 2 h 30 min before take-off. */
const AFTER_LANDING = 90;
const BEFORE_DEPARTURE = 150;
/** A booking without an end time blocks this long. */
const BLOCK_MINUTES = 120;

export type DayActivity = Activity & { place: Place | null };

export interface GatheredDay {
  input: DayInput;
  /** The day's scheduled activities in the order the board shows them. */
  activities: DayActivity[];
  freeFrom: string | null;
  freeUntil: string | null;
}

/** Board order: by time or part of the day (the part first at the same minute), then saved order. */
export const boardOrder = <A extends Pick<Activity, 'startTime' | 'partOfDay' | 'position'>>(
  list: A[],
) => {
  const at = (a: A) => a.startTime ?? placedAt(a.partOfDay);
  return [...list].sort(
    (a, b) =>
      (at(a) ? 0 : 1) - (at(b) ? 0 : 1) ||
      (at(a) ?? '').localeCompare(at(b) ?? '') ||
      (a.startTime ? 1 : 0) - (b.startTime ? 1 : 0) ||
      a.position - b.position,
  );
};

/** Everything the planner needs about one day: stops, the stay, flights, booked events, travel. */
export async function gatherDay(ctx: Context, day: Day): Promise<GatheredDay> {
  const trip = (await ctx.loaders.tripById.load(day.tripId))!;
  const tz = trip.timeZone;
  const t = textFor(ctx.locale).plan;
  const date = day.date.toISOString().slice(0, 10);
  const now = new Date();
  const [rows, bookings, itinerary] = await Promise.all([
    ctx.db.activity.findMany({
      where: { dayId: day.id, status: 'SCHEDULED' },
      include: { place: true },
    }),
    ctx.loaders.bookingsByTrip.load(day.tripId),
    ctx.loaders.itineraryByTrip.load(day.tripId),
  ]);
  const activities = boardOrder(rows);
  const today = itinerary?.day(day.id);
  const entries = today?.entries ?? [];

  // Where the group sleeps anchors the day.
  const stay = today?.stay ?? null;
  let stayPlace: Place | null = null;
  if (stay?.booking.placeId) stayPlace = await ctx.loaders.placeById.load(stay.booking.placeId);
  else if (stay && ctx.places)
    stayPlace = await matchBookingPlace(ctx.db, ctx.places, stay.booking);

  // Travel points: the stay first, then each distinct place.
  const points: Point[] = [];
  const pointOf = new Map<string, number>();
  const addPoint = (p: Place) => {
    if (!pointOf.has(p.id)) {
      pointOf.set(p.id, points.length);
      points.push({ lat: p.lat, lng: p.lng });
    }
    return pointOf.get(p.id)!;
  };
  const anchor = stayPlace ? addPoint(stayPlace) : null;
  activities.forEach((a) => a.place && addPoint(a.place));

  const [matrix, infos] = await Promise.all([
    travelMatrix(points, trip.getAround, ctx.routes),
    Promise.all(
      activities.map((a) =>
        a.place && ctx.places ? planInfo(ctx.places, a.place.googlePlaceId) : null,
      ),
    ),
  ]);

  // Bookings: a plan that stands for a booking keeps its time; other timed bookings block time;
  // flights set when the day can start and must end.
  // Which day a booking is on comes from the itinerary; the arrival and "is this in the trip's
  // zone" checks are the planner's own.
  const booked = new Set(entries.flatMap((e) => (e.booking && e.plan ? [e.booking.id] : [])));
  const fixed = activities.map((a) => Boolean(itinerary?.bookingOf(a.id)));
  const inTrip = (at: Date, zone: string | null) =>
    zone !== null && zoneOffsetMinutes(at, zone) === zoneOffsetMinutes(at, tz);
  let from: DayInput['from'] = null;
  let until: DayInput['until'] = null;
  const blocks: NonNullable<DayInput['blocks']> = [];
  for (const b of bookings) {
    if (b.status === 'CANCELLED' || b.type !== 'FLIGHT' || booked.has(b.id)) continue;
    for (const s of b.segments ?? []) {
      if (s.arrivesAt && localDate(s.arrivesAt, tz) === date && inTrip(s.arrivesAt, s.arriveTz)) {
        const lands = toMinutes(localTime(s.arrivesAt, tz));
        if (!from || lands + AFTER_LANDING > from.at)
          from = { at: lands + AFTER_LANDING, reason: t.lands(hhmm(lands)) };
      }
    }
  }
  for (const e of entries) {
    if (e.kind !== 'BOOKING' || e.plan || !e.time || booked.has(e.booking.id)) continue;
    const { booking: b, segment: s } = e;
    const start = toMinutes(e.time);
    if (b.type === 'FLIGHT') {
      if (s && inTrip(s.departsAt, s.departTz) && (!until || start - BEFORE_DEPARTURE < until.at))
        until = {
          at: start - BEFORE_DEPARTURE,
          reason: t.leaveBy(hhmm(start - BEFORE_DEPARTURE), hhmm(start)),
        };
      continue;
    }
    const endsAt = s ? s.arrivesAt : b.endsAt;
    const end =
      endsAt && localDate(endsAt, e.zone) === date
        ? toMinutes(localTime(endsAt, e.zone))
        : start + BLOCK_MINUTES;
    blocks.push({ title: b.title, from: start, until: Math.max(end, start + 15) });
  }

  const input: DayInput = {
    locale: ctx.locale,
    weekday: day.date.getUTCDay(),
    pace: trip.pace,
    anchor,
    travel: (a, b) => matrix[a]?.[b] ?? null,
    from,
    until,
    blocks,
    now: localDate(now, tz) === date ? toMinutes(localTime(now, tz)) : null,
    stops: activities.map((a, i) => {
      const info = infos[i];
      return {
        id: a.id,
        title: a.title,
        startTime: a.startTime,
        partOfDay: a.partOfDay,
        durationMinutes: a.durationMinutes,
        fixed: fixed[i]!,
        point: a.place ? pointOf.get(a.place.id)! : null,
        kind: kindOf(info?.primaryType),
        hours: info?.periods.length ? info.periods : null,
      };
    }),
  };
  return {
    input,
    activities,
    freeFrom: from ? hhmm(from.at) : null,
    freeUntil: until ? hhmm(until.at) : null,
  };
}

const memo = new WeakMap<Context, Map<string, Promise<GatheredDay>>>();
/** One gather per day per request (plan and arrangement share it). */
export function gatherDayOnce(ctx: Context, day: Day) {
  let m = memo.get(ctx);
  if (!m) memo.set(ctx, (m = new Map()));
  let p = m.get(day.id);
  if (!p) m.set(day.id, (p = gatherDay(ctx, day)));
  return p;
}

export { arrangeDay, planDay };

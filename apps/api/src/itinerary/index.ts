/**
 * The Itinerary module: where every booking and scheduled plan sits on the trip's days
 * (docs/adr/0002, GLOSSARY "Itinerary"). Pure: plain values in, the whole itinerary out.
 * Everything that shows or reasons about a day reads it instead of placing bookings itself.
 */
import type { Activity, BookingSegment } from '../generated/prisma/client.js';
import { timedParts } from '../bookings/service.js';
import type { BookingModel, CarRentalDayModel, StayNightModel } from '../graphql/models.js';
import { daysBetween, localDate, localTime } from '../lib/time.js';
import { matchBooking } from './match.js';
import { placedAt } from './partOfDay.js';

/** The fields of a plan (activity) the itinerary reads. */
export type PlanLike = Pick<
  Activity,
  'id' | 'dayId' | 'status' | 'position' | 'startTime' | 'partOfDay' | 'title' | 'location'
>;

export interface ItineraryInput<P extends PlanLike = Activity> {
  trip: { timeZone: string; startDate: Date; endDate: Date };
  /** The trip's days (any order). */
  days: { id: string; date: Date }[];
  bookings: BookingModel[];
  /** Plans of the trip; only scheduled ones with a day are placed. */
  plans: P[];
}

/** One row of an itinerary day. A booking entry may carry the plan that stands for it. */
export type Entry<P extends PlanLike = Activity> =
  | {
      kind: 'BOOKING' | 'CHECK_IN' | 'CHECK_OUT' | 'PICK_UP' | 'DROP_OFF';
      /** Local "HH:mm" in `zone`. */
      time: string | null;
      /** The zone the entry is placed in: the leg's departure zone, else the booking's, else the trip's. */
      zone: string;
      booking: BookingModel;
      /** The flight or train leg this entry is, if any. */
      segment: BookingSegment | null;
      plan: P | null;
    }
  | { kind: 'PLAN'; time: string | null; booking: null; segment: null; plan: P };

export interface ItineraryDay<P extends PlanLike = Activity> {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** Where the group sleeps that night, or the stay checked out of that morning. */
  stay: StayNightModel | null;
  /** The rental car the group has that day, pick-up and return days included. */
  carRental: CarRentalDayModel | null;
  /** In the one itinerary order (timed by time, booking first, parts of the day among them; untimed plans; untimed bookings). */
  entries: Entry<P>[];
}

/** How far past the trip's dates a booking may fall and still be a near miss (GLOSSARY). */
export const NEAR_MISS_DAYS = 2;

export interface Itinerary<P extends PlanLike = Activity> {
  days: ItineraryDay<P>[];
  /** Bookings with a day at most NEAR_MISS_DAYS outside the trip: the dates are probably wrong. */
  nearMiss: BookingModel[];
  /** Bookings with a day further outside: listed apart, and they don't stretch `datesToFit`. */
  outside: BookingModel[];
  /** The smallest dates that keep the trip and every near miss; null when they already fit. */
  datesToFit: { startDate: string; endDate: string } | null;
  day(id: string): ItineraryDay<P> | null;
  /** The booking a scheduled plan stands for, if it was paired with one. */
  bookingOf(planId: string): BookingModel | null;
}

/** Placed in the zone the booking happens in: the leg's departure zone, the booking's, the trip's. */
function placedEntries(b: BookingModel, tripZone: string) {
  const zone = b.timeZone ?? tripZone;
  if (b.type === 'STAY' || b.type === 'CAR_RENTAL') {
    // Both ends of a stay or a car rental are on the itinerary: arriving and leaving matter.
    const stay = b.type === 'STAY';
    const ends = [
      { kind: stay ? ('CHECK_IN' as const) : ('PICK_UP' as const), at: b.startsAt },
      { kind: stay ? ('CHECK_OUT' as const) : ('DROP_OFF' as const), at: b.endsAt },
    ];
    return ends.flatMap(({ kind, at }) =>
      at
        ? [{ date: localDate(at, zone), kind, time: localTime(at, zone), zone, segment: null }]
        : [],
    );
  }
  return timedParts(b).map((p) => {
    const z = p.segment?.departTz ?? zone;
    return {
      date: localDate(p.at, z),
      kind: 'BOOKING' as const,
      time: localTime(p.at, z),
      zone: z,
      segment: p.segment,
    };
  });
}

function carRentalOn(
  bookings: BookingModel[],
  date: string,
  tripZone: string,
): CarRentalDayModel | null {
  for (const b of bookings) {
    if (b.type !== 'CAR_RENTAL' || b.status === 'CANCELLED' || !b.startsAt || !b.endsAt) continue;
    const zone = b.timeZone ?? tripZone;
    const pickUp = localDate(b.startsAt, zone);
    const dropOff = localDate(b.endsAt, zone);
    if (date < pickUp || date > dropOff) continue;
    return {
      booking: b,
      day: daysBetween(pickUp, date) + 1,
      days: daysBetween(pickUp, dropOff) + 1,
      isPickUp: date === pickUp,
      isDropOff: date === dropOff,
    };
  }
  return null;
}

function stayOn(bookings: BookingModel[], date: string, tripZone: string): StayNightModel | null {
  for (const b of bookings) {
    if (b.type !== 'STAY' || b.status === 'CANCELLED' || !b.startsAt || !b.endsAt) continue;
    const zone = b.timeZone ?? tripZone;
    const inDate = localDate(b.startsAt, zone);
    const outDate = localDate(b.endsAt, zone);
    if (date < inDate || date > outDate) continue;
    const isCheckOut = date === outDate;
    return {
      booking: b,
      nights: Math.max(1, daysBetween(inDate, outDate)),
      night: isCheckOut ? 0 : daysBetween(inDate, date) + 1,
      isCheckIn: date === inDate,
      isCheckOut,
    };
  }
  return null;
}

/** Where an entry sits in the day: its time, else its plan's part of the day. */
const at = (e: Entry<PlanLike>) => e.time ?? placedAt(e.plan?.partOfDay);

/**
 * Timed by time (at the same minute: a part of the day, a booking, a plan), then untimed plans,
 * then untimed bookings.
 */
function rank(e: Entry<PlanLike>) {
  if (at(e)) return 0;
  return e.kind === 'PLAN' ? 1 : 2;
}
const tie = (e: Entry<PlanLike>) => (!e.time && at(e) ? 0 : e.kind === 'PLAN' ? 2 : 1);
function inOrder<P extends PlanLike>(entries: Entry<P>[]): Entry<P>[] {
  // Array.prototype.sort is stable: bookings keep load order, plans keep saved order.
  return entries.sort(
    (x, y) => rank(x) - rank(y) || (at(x) ?? '').localeCompare(at(y) ?? '') || tie(x) - tie(y),
  );
}

export function composeItinerary<P extends PlanLike>(input: ItineraryInput<P>): Itinerary<P> {
  const tz = input.trip.timeZone;
  const bookings = input.bookings.filter((b) => b.status !== 'CANCELLED');

  const placed = new Map<string, Entry<P>[]>();
  for (const b of bookings) {
    for (const { date, ...p } of placedEntries(b, tz)) {
      const list = placed.get(date) ?? [];
      list.push({ ...p, booking: b, plan: null });
      placed.set(date, list);
    }
  }

  const plansByDay = new Map<string, P[]>();
  for (const p of input.plans) {
    if (p.status !== 'SCHEDULED' || !p.dayId) continue;
    const list = plansByDay.get(p.dayId) ?? [];
    list.push(p);
    plansByDay.set(p.dayId, list);
  }

  const pairs = new Map<string, BookingModel>();
  const days = [...input.days]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map((d): ItineraryDay<P> => {
      const date = d.date.toISOString().slice(0, 10);
      const entries: Entry<P>[] = [...(placed.get(date) ?? [])];
      const plans = (plansByDay.get(d.id) ?? []).sort((a, b) => a.position - b.position);
      for (const plan of plans) {
        // A plan that stands for a booking is shown once: on the booking's entry.
        const booked = matchBooking(plan, date, bookings, tz);
        const entry = booked && entries.find((e) => e.booking?.id === booked.id && !e.plan);
        if (entry) {
          entry.plan = plan;
          pairs.set(plan.id, booked);
          continue;
        }
        entries.push({ kind: 'PLAN', time: plan.startTime, booking: null, segment: null, plan });
      }
      return {
        id: d.id,
        date,
        stay: stayOn(bookings, date, tz),
        carRental: carRentalOn(bookings, date, tz),
        entries: inOrder(entries),
      };
    });

  // Booking days that miss the trip's dates, judged by the farthest one.
  const start = input.trip.startDate.toISOString().slice(0, 10);
  const end = input.trip.endDate.toISOString().slice(0, 10);
  const nearMiss: BookingModel[] = [];
  const outside: BookingModel[] = [];
  const fit = [start, end];
  for (const b of bookings) {
    const dates = placedEntries(b, tz).map((p) => p.date);
    const miss = Math.max(
      0,
      ...dates.map((d) => Math.max(daysBetween(d, start), daysBetween(end, d))),
    );
    if (miss === 0) continue;
    if (miss > NEAR_MISS_DAYS) {
      outside.push(b);
      continue;
    }
    nearMiss.push(b);
    fit.push(...dates);
  }
  fit.sort();
  const datesToFit =
    fit[0] === start && fit[fit.length - 1] === end
      ? null
      : { startDate: fit[0]!, endDate: fit[fit.length - 1]! };

  const byId = new Map(days.map((d) => [d.id, d]));
  return {
    days,
    nearMiss,
    outside,
    datesToFit,
    day: (id) => byId.get(id) ?? null,
    bookingOf: (planId) => pairs.get(planId) ?? null,
  };
}

/**
 * The Itinerary module: where every booking and scheduled plan sits on the trip's days
 * (docs/adr/0002, GLOSSARY "Itinerary"). Pure: plain values in, the whole itinerary out.
 * Everything that shows or reasons about a day reads it instead of placing bookings itself.
 */
import type { Activity, BookingSegment } from '../generated/prisma/client.js';
import { timedParts } from '../bookings/service.js';
import type { BookingModel, StayNightModel } from '../graphql/models.js';
import { daysBetween, localDate, localTime } from '../lib/time.js';
import { matchBooking } from './match.js';

/** The fields of a plan (activity) the itinerary reads. */
export type PlanLike = Pick<
  Activity,
  'id' | 'dayId' | 'status' | 'position' | 'startTime' | 'title' | 'location'
>;

export interface ItineraryInput<P extends PlanLike = Activity> {
  trip: { timeZone: string };
  /** The trip's days (any order). */
  days: { id: string; date: Date }[];
  bookings: BookingModel[];
  /** Plans of the trip; only scheduled ones with a day are placed. */
  plans: P[];
}

/** One row of an itinerary day. A booking entry may carry the plan that stands for it. */
export type Entry<P extends PlanLike = Activity> =
  | {
      kind: 'BOOKING' | 'CHECK_IN' | 'CHECK_OUT';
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
  /** In the one itinerary order (timed by time, booking first; untimed plans; untimed bookings). */
  entries: Entry<P>[];
}

export interface Itinerary<P extends PlanLike = Activity> {
  days: ItineraryDay<P>[];
  day(id: string): ItineraryDay<P> | null;
  /** The booking a scheduled plan stands for, if it was paired with one. */
  bookingOf(planId: string): BookingModel | null;
}

/** Placed in the zone the booking happens in: the leg's departure zone, the booking's, the trip's. */
function placedEntries(b: BookingModel, tripZone: string) {
  const zone = b.timeZone ?? tripZone;
  if (b.type === 'STAY') {
    const ends = [
      { kind: 'CHECK_IN' as const, at: b.startsAt },
      { kind: 'CHECK_OUT' as const, at: b.endsAt },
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

/** Timed by time (booking before plan at the same minute), then untimed plans, then untimed bookings. */
function rank(e: Entry<PlanLike>) {
  if (e.time) return 0;
  return e.kind === 'PLAN' ? 1 : 2;
}
function inOrder<P extends PlanLike>(entries: Entry<P>[]): Entry<P>[] {
  // Array.prototype.sort is stable: bookings keep load order, plans keep saved order.
  return entries.sort(
    (x, y) =>
      rank(x) - rank(y) ||
      (x.time ?? '').localeCompare(y.time ?? '') ||
      (x.kind === 'PLAN' ? 1 : 0) - (y.kind === 'PLAN' ? 1 : 0),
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
      return { id: d.id, date, stay: stayOn(bookings, date, tz), entries: inOrder(entries) };
    });

  const byId = new Map(days.map((d) => [d.id, d]));
  return {
    days,
    day: (id) => byId.get(id) ?? null,
    bookingOf: (planId) => pairs.get(planId) ?? null,
  };
}

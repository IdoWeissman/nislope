import type { CaptureTrip } from './capture';
import type { CaptureStore } from './capturedPayments';

/**
 * To review doesn't linger (spec #132, stories 43–44): one reminder when the trip ends while
 * captured payments still wait, and quiet deletion 7 days after the end. Plain TypeScript, so the
 * app, the headless capture task and the tests run the same rules.
 */

/** Days a trip's captured payments are kept after it ends. */
export const KEEP_DAYS = 7;

/** Minutes east of UTC in `timeZone` at an instant (Lisbon in summer: 60). */
function offsetMinutes(timeZone: string, at: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(new Date(at));
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
  );
  return Math.round((local - Math.floor(at / 60_000) * 60_000) / 60_000);
}

/** The instant a "YYYY-MM-DD" day starts in a time zone (UTC for one the phone doesn't know). */
function startOfDay(day: string, addDays: number, timeZone: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const wall = Date.UTC(y, m - 1, d + addDays);
  try {
    // The zone's offset at a first guess, then again at the answer (a clock change in between).
    let at = wall - offsetMinutes(timeZone, wall) * 60_000;
    at = wall - offsetMinutes(timeZone, at) * 60_000;
    return new Date(at);
  } catch {
    return new Date(wall);
  }
}

/**
 * When a trip's To review is due: the reminder at the end of its last day (midnight after
 * `endDate`, in the trip's time zone), and deletion 7 days after that, on the trip's calendar.
 */
export function reviewExpiry(trip: Pick<CaptureTrip, 'endDate' | 'timeZone'>): {
  remindAt: Date;
  deleteAt: Date;
} {
  return {
    remindAt: startOfDay(trip.endDate, 1, trip.timeZone),
    deleteAt: startOfDay(trip.endDate, 1 + KEEP_DAYS, trip.timeZone),
  };
}

/** The reminder that a trip's To review still has payments, posted when the trip ends. */
export interface ReviewReminder {
  /** One per trip: scheduling it again replaces the earlier one. */
  tripId: string;
  at: Date;
  title: string;
  body: string;
  /** Tapping it opens this trip's Mine tab (reviewTripOf). */
  data: { reviewTripId: string };
}

/** The phone's scheduled notifications, for reminders (notifications.ts on the phone). */
export interface ReminderScheduler {
  /** Trips with a reminder still to come. */
  scheduled(): Promise<string[]>;
  /** Schedules the trip's reminder, replacing one already scheduled. */
  schedule(reminder: ReviewReminder): Promise<void>;
  cancel(tripId: string): Promise<void>;
}

/** "2 payments from Lisbon are waiting in To review. They're deleted from this phone 7 days after the trip." */
export function reviewReminderOf(trip: CaptureTrip, count: number): ReviewReminder {
  const from = `from ${trip.name || 'your trip'}`;
  const body =
    count === 1
      ? `1 payment ${from} is waiting in To review. It’s deleted from this phone ${KEEP_DAYS} days after the trip.`
      : `${count} payments ${from} are waiting in To review. They’re deleted from this phone ${KEEP_DAYS} days after the trip.`;
  return {
    tripId: trip.id,
    at: reviewExpiry(trip).remindAt,
    title: 'Payments to review',
    body,
    data: { reviewTripId: trip.id },
  };
}

/** The trip a reminder's data opens (its Mine tab), or null for any other notification. */
export function reviewTripOf(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const { reviewTripId } = data as Record<string, unknown>;
  return typeof reviewTripId === 'string' ? reviewTripId : null;
}

export interface TidyOptions {
  now?: Date;
  /** Where reminders are scheduled; none (no reminders) where the phone can't show them. */
  reminders?: ReminderScheduler;
}

/**
 * Keeps To review tidy: deletes, quietly, every captured payment whose trip ended 7 days ago or
 * more, and keeps one reminder scheduled for the end of each trip that hasn't ended and still has
 * payments waiting (moved when its dates change, cancelled when its To review empties). A trip
 * that has ended is never scheduled again, so the reminder comes once. Run when the app opens or
 * comes to the foreground, when the trips context or To review changes, and whenever a capture
 * runs. Returns the deleted payments' ids (their notifications can go too). A payment from
 * overlapping trips (not yet chosen) counts in each of their reminders and is deleted once every
 * one of them is 7 days past its end. Payments of a trip missing from the trips (deleted, or I left
 * it) are deleted too, but only once the trips were loaded from Nislope since sign-in (`refreshed`),
 * never on an old or empty copy.
 */
export async function tidyToReview(
  store: CaptureStore,
  { now = new Date(), reminders }: TidyOptions = {},
): Promise<string[]> {
  const context = await store.context();
  // Nothing known (signed out, or before the first load): no reminder about anything.
  if (!context) {
    if (reminders) for (const tripId of await reminders.scheduled()) await reminders.cancel(tripId);
    return [];
  }
  const expiries = new Map(context.trips.map((trip) => [trip.id, reviewExpiry(trip)]));
  const expired = (tripId: string) => {
    const expiry = expiries.get(tripId);
    // A trip missing from trips loaded since sign-in was deleted, or I left it.
    if (expiry === undefined) return context.refreshed === true;
    return expiry.deleteAt <= now;
  };
  const deleted: string[] = [];
  // A payment from overlapping trips waits on each of them: it goes once all of them are past.
  for (const payment of await store.listAll())
    if ((payment.tripIds ?? [payment.tripId]).every(expired)) {
      await store.remove(payment.id);
      deleted.push(payment.id);
    }
  const due: ReviewReminder[] = [];
  for (const trip of context.trips) {
    const { remindAt } = expiries.get(trip.id)!;
    if (remindAt <= now) continue;
    const waiting = await store.list(trip.id);
    if (waiting.length > 0) due.push(reviewReminderOf(trip, waiting.length));
  }
  if (reminders) {
    const keep = new Set(due.map((r) => r.tripId));
    for (const tripId of await reminders.scheduled())
      if (!keep.has(tripId)) await reminders.cancel(tripId);
    for (const reminder of due) await reminders.schedule(reminder);
  }
  return deleted;
}

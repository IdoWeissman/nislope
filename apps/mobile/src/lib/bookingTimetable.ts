import type { BookingType } from '../gql/graphql';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { bookingRows, groupRowsByDay, localDay, localTime, type BookingRow } from './shared';

/** What the timetable needs of a booking (the list query's fields). */
export interface TimetableBooking {
  id: string;
  type: BookingType;
  status: string;
  startLocal?: string | null;
  endLocal?: string | null;
  travellers?: number | null;
  segments: { departLocal: string; arriveLocal?: string | null }[];
}

export interface TimetableDay<B> {
  /** Local date "YYYY-MM-DD", or null for bookings without a date. */
  date: string | null;
  rows: BookingRow<B>[];
}

/**
 * The Bookings timetable (rules §2 · 08, the same on the phone): one row per booking and per leg,
 * grouped by the day it starts. Anything still in effect today (a stay, a multi-day tour) is pinned
 * to Today instead of folding away with the day it began; earlier days hold only finished rows and
 * fold into one line. `next` is the first row still ahead, whatever the filter shows.
 *
 * `today` is the trip's local date and `nowKey` its local "YYYY-MM-DDTHH:mm".
 */
export function bookingTimetable<B extends TimetableBooking>(
  bookings: B[],
  today: string,
  nowKey: string,
) {
  const rows = bookingRows(bookings) as BookingRow<B>[];
  // The web's isPast: an earlier day is done; today is done only once its time has passed.
  const isDone = (r: BookingRow<B>) => {
    if (!r.end) return false;
    const date = r.end.slice(0, 10);
    if (date !== today) return date < today;
    const time = localTime(r.end);
    return !!time && time < nowKey.slice(11, 16);
  };
  const live = (r: BookingRow<B>) => r.booking.status !== 'CANCELLED';
  const nextKey =
    rows.find((r) => r.start && r.start.slice(0, 16) >= nowKey && live(r))?.key ?? null;
  const ongoing = rows.filter(
    (r) =>
      r.start &&
      r.end &&
      r.start.slice(0, 10) < today &&
      r.end.slice(0, 10) >= today &&
      !isDone(r) &&
      live(r),
  );
  const days: TimetableDay<B>[] = groupRowsByDay(rows.filter((r) => !ongoing.includes(r))).map(
    (g) => ({ date: g.date, rows: g.items }),
  );
  if (ongoing.length > 0) {
    let todayGroup = days.find((d) => d.date === today);
    if (!todayGroup) {
      todayGroup = { date: today, rows: [] };
      const at = days.findIndex((d) => d.date === null || d.date > today);
      days.splice(at === -1 ? days.length : at, 0, todayGroup);
    }
    todayGroup.rows.unshift(...ongoing);
  }
  const earlier = days.filter((d) => d.date !== null && d.date < today);
  const rest = days.filter((d) => !earlier.includes(d));
  return {
    rows,
    earlier,
    rest,
    earlierRows: earlier.reduce((n, d) => n + d.rows.length, 0),
    nextKey,
    isDone,
    isOngoing: (r: BookingRow<B>) => ongoing.includes(r),
  };
}

/** "Staying · night 3 of 5 · check-out Wed, May 19 · 11:00" for a row pinned to Today. */
export function stayingLine(
  r: { booking: { type: string }; start: string | null; end: string | null },
  today: string,
): string {
  const day = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const startDay = r.start!.slice(0, 10);
  const end = r.end!;
  const until = [localDay(end), localTime(end)].filter(Boolean).join(' · ');
  if (r.booking.type === 'STAY') {
    const nights = Math.max(1, Math.round((day(end.slice(0, 10)) - day(startDay)) / 86_400_000));
    const night = Math.min(nights, Math.round((day(today) - day(startDay)) / 86_400_000) + 1);
    return messagesFor().bookings.staying(night, nights, until);
  }
  if (r.booking.type === 'CAR_RENTAL') {
    const days = Math.round((day(end.slice(0, 10)) - day(startDay)) / 86_400_000) + 1;
    const n = Math.min(days, Math.round((day(today) - day(startDay)) / 86_400_000) + 1);
    return messagesFor().bookings.carDay(n, days, until);
  }
  return messagesFor().bookings.inProgress(until);
}

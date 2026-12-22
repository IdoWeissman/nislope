import { agendaStates, endsAt, type AgendaState } from '../../lib/bookings';
import type { Day, ItineraryActivity } from './queries';

/** A booking on a day, placed by the server (docs/adr/0002): one leg, or one booking's start. */
export type DayBookingEntry = Day['bookingEntries'][number];

/**
 * The booking cards a day shows on their own: bookings, and a car rental's pick-up and return.
 * Not a stay's check-in or check-out (the stay strip says those), and not a booking a scheduled
 * plan already stands for (the plan's card shows it).
 */
export function shownBookings(day: Pick<Day, 'bookingEntries'>): DayBookingEntry[] {
  return day.bookingEntries.filter(
    (e) => (e.kind === 'BOOKING' || e.kind === 'PICK_UP' || e.kind === 'DROP_OFF') && !e.plan,
  );
}

/** A stable key for a booking entry: a round trip's two legs, or a stay's two ends, differ. */
export function entryKey(e: Pick<DayBookingEntry, 'kind' | 'booking' | 'segment'>): string {
  return `${e.booking.id}:${e.segment?.id ?? e.kind}`;
}

/** `end`: when it's over that day, once `withEnds` has looked it up. */
export type Entry<B> = { time: string | null; end?: string | null } & (
  { kind: 'booking'; entry: B } | { kind: 'activity'; id: string }
);

/**
 * One day in time order (rules §2 · 03). Anything with a time is placed by its time — a booking
 * before a plan at the same minute — then plans without a time in their saved order, then
 * bookings whose time is still missing.
 */
export function dayTimeline<B extends { time: string | null }>(
  activityIds: string[],
  timeOf: (activityId: string) => string | null | undefined,
  bookings: B[],
): Entry<B>[] {
  const entries: (Entry<B> & { rank: number; seq: number })[] = [
    ...bookings.map((entry, seq) => ({
      kind: 'booking' as const,
      entry,
      time: entry.time,
      rank: entry.time ? 0 : 2,
      seq,
    })),
    ...activityIds.map((id, seq) => {
      const time = timeOf(id) ?? null;
      return { kind: 'activity' as const, id, time, rank: time ? 0 : 1, seq };
    }),
  ];
  entries.sort(
    (x, y) =>
      x.rank - y.rank ||
      (x.time ?? '').localeCompare(y.time ?? '') ||
      (x.kind === y.kind ? 0 : x.kind === 'booking' ? -1 : 1) ||
      x.seq - y.seq,
  );
  return entries.map(({ rank: _rank, seq: _seq, ...e }) => e as Entry<B>);
}

/** A day's entries with when each one ends, so what's still on never reads as done. */
export function withEnds(
  entries: readonly Entry<DayBookingEntry>[],
  day: Pick<Day, 'date'> | undefined,
  byId: ReadonlyMap<string, ItineraryActivity>,
): Entry<DayBookingEntry>[] {
  const date = day?.date.slice(0, 10) ?? '';
  return entries.map((e) => {
    if (e.kind === 'booking') return { ...e, end: endsAt(e.entry, date) };
    const activity = byId.get(e.id);
    return { ...e, end: endsAt({ time: e.time, activity, booking: activity?.booking }, date) };
  });
}

/** Activity ids of a day in the order the timeline shows them (what the drag-and-drop list must use). */
export function orderedActivities(
  activityIds: string[],
  timeOf: (activityId: string) => string | null | undefined,
): string[] {
  return dayTimeline(activityIds, timeOf, []).flatMap((e) => (e.kind === 'activity' ? [e.id] : []));
}

/**
 * Each entry's state on the day (rules §2 · 03 Today): on today, "done" / "now" (in progress) /
 * "next" / "ahead" by the destination's clock, the same rule as Today's timetable; a day gone by
 * is all done, a day ahead has nothing done or next. Entries without a time are "untimed". This is
 * the one place that decides it: the cards, the day check and dragging all follow it.
 */
export function entryStates(
  entries: readonly { time: string | null; end?: string | null }[],
  day: { isToday?: boolean; isPast?: boolean },
  now: string,
  out?: readonly boolean[],
): AgendaState[] {
  if (day.isPast) return entries.map(() => 'done');
  return agendaStates(entries, day.isToday ? now : '', out);
}

/**
 * The rows a day shows, each with its state. States come from the whole day, then the hidden
 * activities (My plans) leave: what's over stays over when the plan after it is out of sight.
 */
export function dayRows<B extends { time: string | null }>(
  entries: readonly Entry<B>[],
  day: { isToday?: boolean; isPast?: boolean },
  now: string,
  out: ReadonlySet<string>,
  hidden: ReadonlySet<string>,
): { entry: Entry<B>; state: AgendaState }[] {
  const has = (set: ReadonlySet<string>, e: Entry<B>) => e.kind === 'activity' && set.has(e.id);
  const states = entryStates(
    entries,
    day,
    now,
    entries.map((e) => has(out, e)),
  );
  return entries.flatMap((entry, i) => (has(hidden, entry) ? [] : [{ entry, state: states[i]! }]));
}

/** Plans already finished: their warnings no longer ask for anything. */
export function doneActivityIds(
  entries: readonly ({ kind: 'activity'; id: string } | { kind: 'booking' })[],
  states: readonly AgendaState[],
): Set<string> {
  return new Set(
    entries.flatMap((e, i) => (e.kind === 'activity' && states[i] === 'done' ? [e.id] : [])),
  );
}

/** Each day's activities without the hidden ones (My plans leaves out what the viewer isn't joining). */
export function visibleItems(
  items: Record<string, string[]>,
  hidden: ReadonlySet<string>,
): Record<string, string[]> {
  if (hidden.size === 0) return items;
  return Object.fromEntries(
    Object.entries(items).map(([day, ids]) => [day, ids.filter((id) => !hidden.has(id))]),
  );
}

import { messagesFor } from '../../lib/i18n/messages';
import type { Column } from './Board';
import { UNPLANNED } from './queries';

/** "Today · Tue, Dec 22", "Day 3 · Wed, Dec 23". */
export function dayTitle(c: Column): string {
  const t = messagesFor().itinerary;
  if (!c.day) return t.unplanned;
  return c.isToday ? t.form.today(c.sublabel) : `${c.label} · ${c.sublabel}`;
}

/** Days to choose from: the trip's days in order, then Unplanned. */
export const dayOptions = (columns: Column[]): { value: string; label: string }[] => [
  ...columns.filter((c) => c.day).map((c) => ({ value: c.id, label: dayTitle(c) })),
  { value: UNPLANNED, label: messagesFor().itinerary.form.noDay },
];

/** Where a list of days to move to opens: at the first one that isn't over, other than its own. */
export const firstDayAhead = (columns: Column[], own: string): string | undefined =>
  columns.find((c) => c.day && !c.isPast && c.id !== own)?.id;

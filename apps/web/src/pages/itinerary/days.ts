import { messagesFor } from '../../lib/i18n/messages';
import type { Column } from './Board';
import { UNPLANNED } from './queries';

/** "Today · Tue, Dec 22", "Day 3 · Wed, Dec 23". */
export function dayTitle(c: Column): string {
  const t = messagesFor().itinerary;
  if (!c.day) return t.unplanned;
  return c.isToday ? t.form.today(c.sublabel) : `${c.label} · ${c.sublabel}`;
}

/** Days to choose from: the ones still ahead first, then Unplanned, then the days gone by. */
export function dayOptions(columns: Column[], current: string): { value: string; label: string }[] {
  const days = columns.filter((c) => c.day);
  const option = (c: Column) => ({ value: c.id, label: dayTitle(c) });
  return [
    ...days.filter((c) => !c.isPast || c.id === current).map(option),
    { value: UNPLANNED, label: messagesFor().itinerary.form.noDay },
    ...days.filter((c) => c.isPast && c.id !== current).map(option),
  ];
}

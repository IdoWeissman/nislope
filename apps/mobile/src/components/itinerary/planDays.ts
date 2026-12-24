import { messagesFor } from '../../../../web/src/lib/i18n/messages';
import { formatDay } from '../../lib/format';
import type { PickerOption } from '../../lib/pickers';

/** The value a day picker uses for a plan without a day. */
export const UNPLANNED = 'unplanned';

export interface PlanDay {
  id: string;
  date: string;
  position: number;
}

/** "Today · Tue, Dec 22", "Day 4 · Wed, Dec 23". */
export function dayTitle(d: PlanDay, today: string): string {
  const it = messagesFor().itinerary;
  return d.date.slice(0, 10) === today
    ? it.form.today(formatDay(d.date))
    : it.app.dayLabel(d.position + 1, formatDay(d.date));
}

/** Days to choose from, as on the web: the trip's days in order, then Unplanned. */
export const dayOptions = (days: PlanDay[], today: string): PickerOption[] => [
  ...days.map((d) => ({ value: d.id, label: dayTitle(d, today) })),
  { value: UNPLANNED, label: messagesFor().itinerary.form.noDay },
];

/** Where a list of days to move to opens: at the first one that isn't over, other than its own. */
export const firstDayAhead = (days: PlanDay[], today: string, own: string): string | undefined =>
  days.find((d) => d.date.slice(0, 10) >= today && d.id !== own)?.id;

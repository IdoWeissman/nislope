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

/** Days to choose from, as on the web: the ones still ahead, then Unplanned, then the days gone by. */
export function dayOptions(days: PlanDay[], today: string, current: string): PickerOption[] {
  const option = (d: PlanDay) => ({ value: d.id, label: dayTitle(d, today) });
  const past = (d: PlanDay) => d.date.slice(0, 10) < today && d.id !== current;
  return [
    ...days.filter((d) => !past(d)).map(option),
    { value: UNPLANNED, label: messagesFor().itinerary.form.noDay },
    ...days.filter(past).map(option),
  ];
}

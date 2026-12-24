import type { ReactNode } from 'react';
import { dayHeading } from './shared';
import { messagesFor } from '../../../web/src/lib/i18n/messages';

export interface PickerOption {
  value: string;
  label: string;
  detail?: string;
  /** Decorative, before the label. */
  icon?: ReactNode;
  /** Always in view, above the choices that scroll. */
  pinned?: boolean;
}

const STEPS = Array.from({ length: 96 }, (_, i) => {
  const v = `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`;
  return { value: v, label: v };
});

/**
 * Times in 15-minute steps (the web's Time field). A time read from a file (06:10) is kept as an
 * option in its place, so picking never silently rounds it. `empty` labels the "no time" choice.
 */
export function timeOptions(
  current: string,
  empty = messagesFor().itinerary.anyTime,
): PickerOption[] {
  const steps =
    current && !STEPS.some((s) => s.value === current)
      ? [...STEPS, { value: current, label: current }].sort((a, b) =>
          a.value.localeCompare(b.value),
        )
      : STEPS;
  return [{ value: '', label: empty }, ...steps];
}

const DAY = 86_400_000;
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Dates for a booking: from a month before the trip to a month after it, each labelled like the
 * Bookings headings ("Sun, Nov 29 · Day 1"), so the trip's own days stand out. A date already set
 * outside that range stays an option. `empty` adds a "not set" choice first (end dates).
 */
export function dateOptions(
  tripStart: string,
  tripEnd: string,
  current: string,
  empty?: string,
): PickerOption[] {
  const start = utc(tripStart) - 30 * DAY;
  const end = utc(tripEnd) + 30 * DAY;
  const days: string[] = [];
  for (let t = start; t <= end; t += DAY) days.push(iso(t));
  if (current && !days.includes(current)) days.push(current);
  days.sort();
  return [
    ...(empty ? [{ value: '', label: empty }] : []),
    ...days.map((d) => ({ value: d, label: dayHeading(d, tripStart, tripEnd) })),
  ];
}

import { intlLocale } from '../../../web/src/lib/i18n/locale';
/**
 * The month grid for the date field (rules §1.5 Date field): weeks start on Sunday like the web's,
 * dates are plain "YYYY-MM-DD" strings in UTC (no time zone can shift a day).
 */

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export const isoDate = (year: number, month: number, day: number) =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

/** { year, month (0–11) } of a "YYYY-MM-DD" date. */
export function monthOf(iso: string) {
  const [y, m] = iso.split('-').map(Number);
  return { year: y!, month: m! - 1 };
}

/** The month `delta` months away. */
export function addMonths(at: { year: number; month: number }, delta: number) {
  const n = at.year * 12 + at.month + delta;
  return { year: Math.floor(n / 12), month: ((n % 12) + 12) % 12 };
}

/** The month's weeks, Sunday first; days outside the month are null. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(Date.UTC(year, month, 1));
  const days = Math.round((Date.UTC(year, month + 1, 1) - first.getTime()) / DAY);
  const cells: (string | null)[] = [
    ...Array.from({ length: first.getUTCDay() }, () => null),
    ...Array.from({ length: days }, (_, i) => isoDate(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** "December 2026". */
export function monthTitle(year: number, month: number) {
  return new Intl.DateTimeFormat(intlLocale(), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month, 1)));
}

/** "Fri, Nov 20, 2026": the date field's trigger (rules §1.5). */
export function longDate(iso: string) {
  return new Intl.DateTimeFormat(intlLocale(), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** The phone's own date today, as "YYYY-MM-DD". */
export function localToday(now = new Date()) {
  return isoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

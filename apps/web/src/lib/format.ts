/** Formatting helpers — docs/design-rules.md §1.7. Dates and numbers follow the app language. */
import { getLocale, intlLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';

const month = () =>
  new Intl.DateTimeFormat(intlLocale(), { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "May 14 – 19" or "May 30 – Jun 2" (en dash); Hebrew "14–19 במאי". */
export function formatDateRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const fmt = month();
  if (getLocale() === 'he')
    return sameMonth
      ? `${start.getUTCDate()}–${fmt.format(end)}`
      : `${fmt.format(start)} – ${fmt.format(end)}`;
  return `${fmt.format(start)} – ${sameMonth ? end.getUTCDate() : fmt.format(end)}`;
}

/**
 * "€1,280.00"; signed adds "+" / "−" (real minus sign). Hebrew gives "1,280.00 €", kept left to
 * right as one piece (an isolate) so the sign stays in front of the number inside Hebrew text.
 */
export function formatMoney(amount: number, currency = 'EUR', signed = false): string {
  const abs = new Intl.NumberFormat(intlLocale(), { style: 'currency', currency })
    .format(Math.abs(amount))
    .replace(/\u200f/g, '');
  const sign = amount < 0 ? '−' : signed && amount !== 0 ? '+' : '';
  return getLocale() === 'he' ? `\u2066${sign}${abs}\u2069` : `${sign}${abs}`;
}

/** "€" for EUR, "$" for USD; the ISO code when the locale has no symbol. */
export function currencySymbol(currency = 'EUR'): string {
  try {
    return (
      new Intl.NumberFormat(intlLocale(), { style: 'currency', currency })
        .formatToParts(0)
        .find((p) => p.type === 'currency')?.value ?? currency
    );
  } catch {
    return currency;
  }
}

/** "YYYY-MM-DD" right now at the destination (falls back to UTC for an unknown zone). */
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** "Sun 16" — compact day label for pickers. */
export function formatDayShort(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  // Hebrew's short weekday is "יום ו׳"; its narrow one ("ו׳") is the compact label.
  const weekday = new Intl.DateTimeFormat(intlLocale(), {
    weekday: getLocale() === 'he' ? 'narrow' : 'short',
    timeZone: 'UTC',
  }).format(d);
  return `${weekday} ${d.getUTCDate()}`;
}

/** "Fri, May 14" */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(intlLocale(), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

/** Parses a decimal string from the API. Display only — never do money math with it. */
export const toNumber = (decimal: string | null | undefined) => (decimal ? Number(decimal) : 0);

/** "2m ago", "1h ago", "Yesterday", then a date. */
export function formatRelative(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  const f = messagesFor().format;
  if (min < 1) return f.justNow;
  if (min < 60) return f.minutesAgo(min);
  const h = Math.floor(min / 60);
  if (h < 24) return f.hoursAgo(h);
  if (h < 48) return f.yesterday;
  return new Intl.DateTimeFormat(intlLocale(), { month: 'short', day: 'numeric' }).format(
    new Date(iso),
  );
}

/** Whole days from today (UTC) until the date. */
export function daysUntil(iso: string, now = new Date()): number {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((new Date(iso).getTime() - today) / 86_400_000);
}

/** "HH:MM" now in a time zone — what has already happened today steps back. */
export function nowHHMM(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    }).format(now);
  } catch {
    return now.toTimeString().slice(0, 5);
  }
}

/** True when a day (YYYY-MM-DD) and optional "HH:MM" are already behind us in the trip's zone. */
export function isPast(date: string, time: string | null | undefined, timeZone: string): boolean {
  if (!date) return false;
  const today = todayIn(timeZone);
  if (date !== today) return date < today;
  return !!time && time < nowHHMM(timeZone);
}

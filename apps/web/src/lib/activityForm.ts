/**
 * What the Add and Edit activity forms share on the web and in the phone app (rules §2 · 03
 * Activity form): the fields, their checks, and what to send. Plain TypeScript, no React.
 */

import { isPartOfDay } from './partOfDay';

export interface ActivityValues {
  title: string;
  /** Null = Unplanned. */
  dayId: string | null;
  /** "HH:mm", a part of the day, or "" for any time. */
  when: string;
  durationMinutes: number | null;
  cost: string;
  location: string;
  notes: string;
  link: string;
}

export type FieldError = 'needsTitle' | 'badCost' | 'badLink';

/** Lengths offered when setting how long something takes. */
export const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360];

/** The offered lengths, plus the one already set when it's none of them. */
export const durationsWith = (current: number | null | undefined): number[] =>
  current && !DURATIONS.includes(current)
    ? [...DURATIONS, current].sort((a, b) => a - b)
    : DURATIONS;

/** A typed cost reads like the API takes it: a decimal comma counts as a point. */
export const costText = (typed: string) => typed.trim().replace(',', '.');

/** "museum.pt/tickets" counts; "ask Dana" and "javascript:…" don't. The API checks it again. */
export function isWebLink(typed: string): boolean {
  const text = typed.trim();
  if (/\s/.test(text)) return false;
  const url = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`;
  try {
    const { protocol, hostname, username } = new URL(url);
    // "dana@mail.com" parses as a user name on mail.com
    return /^https?:$/.test(protocol) && !username && /^[^.]+(\.[^.]+)+\.?$/.test(hostname);
  } catch {
    return false;
  }
}

export function checkActivity(
  v: ActivityValues,
): Partial<Record<'title' | 'cost' | 'link', FieldError>> {
  return {
    ...(!v.title.trim() && { title: 'needsTitle' as const }),
    ...(v.cost.trim() &&
      !/^\d{1,10}(\.\d{1,2})?$/.test(costText(v.cost)) && { cost: 'badCost' as const }),
    ...(v.link.trim() && !isWebLink(v.link) && { link: 'badLink' as const }),
  };
}

/** The values as the API takes them: empty means cleared. */
export const activityInput = (v: ActivityValues) => ({
  title: v.title.trim(),
  dayId: v.dayId,
  ...(isPartOfDay(v.when)
    ? { startTime: null, partOfDay: v.when }
    : { startTime: v.when || null, partOfDay: null }),
  durationMinutes: v.durationMinutes,
  costPerPerson: costText(v.cost) || null,
  description: v.notes.trim() || null,
  link: v.link.trim() || null,
});

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** Something with no set length is taken to last this long. */
const USUAL_MINUTES = 60;
const LATEST = 22 * 60;

interface Timed {
  start: string | null | undefined;
  end?: string | null;
  minutes?: number | null;
}

const clock = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** What to look for on a day where a plan's part of the day has no room. */
export interface Fitting {
  /** Look from here on first ("HH:MM"), then earlier in the day. */
  from: string;
  minutes: number | null;
}

/**
 * The first quarter hour with nothing timed for as long as the plan takes, or null on a full day.
 * Travel isn't counted: it is where a time list opens, never what it picks.
 */
export function firstFreeSlot(
  timed: readonly Timed[],
  { from, minutes }: Fitting,
  now: string | null,
): string | null {
  const length = minutes ?? USUAL_MINUTES;
  const busy = timed.flatMap(({ start, end, minutes: m }) => {
    if (!start) return [];
    const at = toMinutes(start);
    const to = end ? toMinutes(end) : at + (m ?? USUAL_MINUTES);
    return [{ at, to: to < at ? 24 * 60 : to }]; // past midnight
  });
  const first = Math.max(8 * 60, now ? toMinutes(now) : 0);
  const search = (a: number, b: number) => {
    for (let m = Math.ceil(a / 15) * 15; m <= b; m += 15)
      if (m + length <= 24 * 60 && !busy.some((x) => m < x.to && x.at < m + length))
        return clock(m);
    return null;
  };
  const start = Math.max(first, toMinutes(from));
  return search(start, LATEST) ?? search(first, start - 15);
}

/**
 * Where a time list opens (never what it picks): after the day's last timed thing, or from now on
 * today, in quarter hours. An empty day opens at 09:00.
 */
export function nextFreeTime(timed: readonly Timed[], now: string | null): string {
  const ends = timed.flatMap(({ start, end, minutes }) => {
    if (!start) return [];
    const from = toMinutes(start);
    const to = end ? toMinutes(end) : from + (minutes ?? USUAL_MINUTES);
    return [to < from ? LATEST : to]; // past midnight
  });
  const after = Math.max(...ends, now ? toMinutes(now) : 0) || 9 * 60;
  const m = Math.min(Math.ceil(after / 15) * 15, LATEST);
  return clock(m);
}

/** Google Maps directions to an activity: its real place, else its typed location. */
export function activityDirections(a: {
  location?: string | null;
  place?: { lat: number; lng: number } | null;
}): string | null {
  const to = a.place ? `${a.place.lat},${a.place.lng}` : a.location?.trim();
  return to ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}` : null;
}

/** "museum.pt/tickets": a link as people read it. */
export const linkText = (url: string) =>
  url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

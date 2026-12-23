/**
 * The day planner (planning milestone 2): plain, deterministic rules, so results are predictable
 * and testable. No I/O here — `service.ts` gathers the day and the travel times.
 *
 * Times are minutes after local midnight in the trip's time zone.
 */

import type { PartOfDay } from '../generated/prisma/client.js';
import type { Locale } from '../i18n/locale.js';
import { textFor } from '../i18n/text.js';
import { PART_OF_DAY } from '../itinerary/partOfDay.js';

export type Pace = 'RELAXED' | 'BALANCED' | 'PACKED';
export type TravelMode = 'WALK' | 'TRANSIT' | 'DRIVE';
export type StopKind =
  | 'FOOD'
  | 'CAFE'
  | 'MUSEUM'
  | 'PARK'
  | 'SHOW'
  | 'SHOP'
  | 'SIGHT'
  | 'WORSHIP'
  | 'THEME_PARK'
  | 'OTHER';

export type IssueKind =
  | 'CLOSED'
  | 'TIGHT'
  | 'OVERLAP'
  | 'LONG_TRAVEL'
  | 'OUTSIDE_WINDOW'
  | 'RUNS_OVER'
  | 'BOOKING_CLASH'
  | 'PACKED'
  | 'NO_LUNCH';

/** Problems that make a day impossible as planned (the rest are advice). */
export const HARD: ReadonlySet<IssueKind> = new Set([
  'CLOSED',
  'TIGHT',
  'OVERLAP',
  'OUTSIDE_WINDOW',
  'BOOKING_CLASH',
]);

/** Google's opening-hours period: day 0 = Sunday; no `close` = open around the clock. */
export interface Period {
  open: { day: number; hour: number; minute: number };
  close?: { day: number; hour: number; minute: number };
}

export interface Leg {
  minutes: number;
  mode: TravelMode;
  meters: number | null;
  /** From straight-line distance, not a routing service. */
  estimated: boolean;
}

export interface StopInput {
  id: string;
  title: string;
  /** "HH:mm" set by the group, or null ("Any time"). */
  startTime: string | null;
  /** The group's rough time, in place of `startTime`: it goes wherever it fits in that part. */
  partOfDay?: PartOfDay | null;
  /** Set while placing a stop with a part of the day: it doesn't start before this. */
  notBefore?: number;
  durationMinutes: number | null;
  /** Stands for a booking: its time can't move. */
  fixed: boolean;
  /** Index into the travel matrix, or null when the stop has no place. */
  point: number | null;
  kind: StopKind | null;
  /** Null when unknown (no place, or hours not available). */
  hours: Period[] | null;
}

export interface Block {
  title: string;
  from: number;
  until: number;
}

export interface DayInput {
  /** The language of the notes (issues, the arrange reason); English when left out. */
  locale?: Locale;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  pace: Pace;
  /** In the order the day shows them (timed first by time, then untimed in saved order). */
  stops: StopInput[];
  /** Matrix index of where the group sleeps, or null. */
  anchor: number | null;
  travel: (from: number, to: number) => Leg | null;
  /** Earliest time plans can start (e.g. 90 min after the flight lands), and why. */
  from?: { at: number; reason: string } | null;
  /** Latest time plans can end (e.g. leave for the airport), and why. */
  until?: { at: number; reason: string } | null;
  /** Timed bookings that aren't on the board as activities (a show, a tour). */
  blocks?: Block[];
  /** The time now, when the day is today: a stop with a part of the day isn't tried before it. */
  now?: number | null;
  /** When the group leaves in the morning; defaults to the pace's usual start. */
  leaveAt?: number | null;
}

export interface PlannedStop {
  id: string;
  start: number;
  end: number;
  durationMinutes: number;
  durationEstimated: boolean;
  /** How to get here from the previous stop (or the stay); null when unknown. */
  travel: Leg | null;
}

export interface Issue {
  kind: IssueKind;
  activityId: string | null;
  message: string;
}

export interface DayPlan {
  stops: PlannedStop[];
  backToStay: Leg | null;
  issues: Issue[];
  travelMinutes: number;
  /** The day's hours, from the stops somebody timed: a part of the day isn't one. */
  startsAt: number | null;
  endsAt: number | null;
  /** Where every stop was laid out, a part of the day's guessed slot included; never shown. */
  span: { from: number; until: number } | null;
  travelEstimated: boolean;
}

export const PACE: Record<
  Pace,
  { dayStart: number; maxStops: number; budget: number; longLeg: number; label: string }
> = {
  RELAXED: { dayStart: 10 * 60, maxStops: 3, budget: 6 * 60, longLeg: 30, label: 'relaxed' },
  BALANCED: { dayStart: 9 * 60 + 30, maxStops: 5, budget: 9 * 60, longLeg: 40, label: 'balanced' },
  PACKED: {
    dayStart: 8 * 60 + 30,
    maxStops: 7,
    budget: 11 * 60 + 30,
    longLeg: 50,
    label: 'packed',
  },
};

/** Typical visit length when the group hasn't set one. */
export const TYPICAL_MINUTES: Record<StopKind, number> = {
  FOOD: 75,
  CAFE: 45,
  MUSEUM: 120,
  PARK: 90,
  SHOW: 150,
  SHOP: 60,
  SIGHT: 60,
  WORSHIP: 45,
  THEME_PARK: 240,
  OTHER: 90,
};

const WEEK = 7 * 1440;

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};
/** "09:05"; past midnight wraps ("00:30"). */
export const hhmm = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** "1 h 20 min", "45 min". */
export const duration = (minutes: number, locale: Locale = 'en') =>
  textFor(locale).plan.duration(Math.floor(minutes / 60), Math.round(minutes % 60));
export const legText = (leg: Leg, locale: Locale = 'en') => {
  const t = textFor(locale).plan;
  return t.leg(duration(leg.minutes, locale), t.modes[leg.mode], leg.estimated);
};

/** Google primary types → kinds the planner reasons about. */
export function kindOf(primaryType: string | null | undefined): StopKind | null {
  if (!primaryType) return null;
  const t = primaryType;
  if (/restaurant$|^meal_|^food_court$|^diner$|^steak_house$|^pizzeria$/.test(t)) return 'FOOD';
  if (/^(cafe|coffee_shop|bakery|ice_cream_shop|tea_house|dessert_shop|bar|wine_bar|pub)$/.test(t))
    return 'CAFE';
  if (/^(museum|art_gallery|art_museum|history_museum)$/.test(t)) return 'MUSEUM';
  if (/^(amusement_park|water_park|theme_park|zoo|aquarium|wildlife_park)$/.test(t))
    return 'THEME_PARK';
  if (
    /^(park|garden|botanical_garden|beach|national_park|hiking_area|state_park|city_park)$/.test(t)
  )
    return 'PARK';
  if (
    /^(performing_arts_theater|concert_hall|movie_theater|stadium|night_club|opera_house|arena)$/.test(
      t,
    )
  )
    return 'SHOW';
  if (/^(shopping_mall|market|farmers_market)$|_store$/.test(t)) return 'SHOP';
  if (/^(church|mosque|synagogue|hindu_temple|place_of_worship|buddhist_temple|cathedral)$/.test(t))
    return 'WORSHIP';
  if (
    /^(tourist_attraction|historical_landmark|monument|observation_deck|plaza|historical_place|castle|palace|cultural_landmark)$/.test(
      t,
    )
  )
    return 'SIGHT';
  return 'OTHER';
}

const lengthOf = (s: StopInput) => ({
  minutes: s.durationMinutes ?? TYPICAL_MINUTES[s.kind ?? 'OTHER'],
  estimated: s.durationMinutes == null,
});

// ---------- opening hours ----------

/** Open intervals in minutes since Sunday 00:00, unwrapped so close > open. */
function intervals(periods: Period[]): [number, number][] {
  return periods.map((p) => {
    const open = p.open.day * 1440 + p.open.hour * 60 + p.open.minute;
    if (!p.close) return [0, WEEK * 2];
    let close = p.close.day * 1440 + p.close.hour * 60 + p.close.minute;
    if (close <= open) close += WEEK;
    return [open, close];
  });
}

/** Why a visit from `start` to `end` on `weekday` doesn't fit the hours, or null when it does. */
export function closedReason(
  periods: Period[],
  weekday: number,
  start: number,
  end: number,
  locale: Locale = 'en',
): string | null {
  const t = textFor(locale).plan;
  if (!periods.length) return null;
  const all = intervals(periods);
  const s = weekday * 1440 + start;
  const e = weekday * 1440 + end;
  const fits = all.some(([o, c]) =>
    [0, WEEK, -WEEK].some((shift) => o + shift <= s && e <= c + shift),
  );
  if (fits) return null;
  // Openings on this weekday, in local minutes.
  const today = all
    .flatMap(([o, c]) =>
      [0, WEEK, -WEEK].map((shift): [number, number] => [
        o + shift - weekday * 1440,
        c + shift - weekday * 1440,
      ]),
    )
    .filter(([o, c]) => c > 0 && o < 1440)
    .sort((x, y) => x[0] - y[0]);
  if (!today.length) return t.closedOn(t.weekdays[weekday]!);
  const during = today.find(([o, c]) => o <= start && start < c);
  if (during) return t.closesAt(hhmm(during[1]));
  const next = today.find(([o]) => o > start);
  if (next) return t.opensAt(hhmm(next[0]));
  return t.closedAfter(hhmm(today[today.length - 1]![1]));
}

/** When a place next opens at or after `t` on `weekday` (to wait instead of arriving early). */
function openingAtOrAfter(periods: Period[], weekday: number, t: number): number {
  if (!periods.length) return t;
  const base = weekday * 1440;
  let best: number | null = null;
  for (const [o, c] of intervals(periods)) {
    for (const shift of [0, WEEK, -WEEK]) {
      const open = o + shift - base;
      const close = c + shift - base;
      if (open <= t && t < close) return t;
      if (open > t && open < 1440 && (best === null || open < best)) best = open;
    }
  }
  return best ?? t;
}

// ---------- the day ----------

const isFlexible = (s: StopInput) => Boolean(s.partOfDay && !s.startTime);

/** "HH:mm" bounds of a part of the day, in minutes. */
const partMinutes = (part: PartOfDay) => {
  const { from, sort, until } = PART_OF_DAY[part];
  return { from: toMinutes(from), sort: toMinutes(sort), until: toMinutes(until) };
};

/** Times are suggested on the quarter hour, as the time list offers them. */
const quarterAfter = (minutes: number) => Math.ceil(minutes / 15) * 15;

/** Out of its place in the day's order costs this much per place, unless arranging. */
const MOVED = 60;
/** A stop nobody gave a length can be this short before the day is called full. */
const SHORT_VISIT = 30;

/**
 * Gives every stop with a part of the day the slot that causes the least trouble, so "Morning"
 * beside a 09:30 tour isn't called a clash when it fits before or after it. `keepOrder` keeps the
 * place it has in the day already, so the plan reads like the board, unless that causes a problem.
 */
function placeFlexible(input: DayInput, keepOrder: boolean): DayInput {
  if (!input.stops.some(isFlexible)) return input;
  const shownAt = new Map(input.stops.map((s, i) => [s.id, i]));
  let stops = input.stops.filter((s) => !isFlexible(s));
  for (const s of input.stops.filter(isFlexible)) {
    const part = partMinutes(s.partOfDay!);
    const usual = Math.max(part.sort, input.leaveAt ?? PACE[input.pace].dayStart);
    const starts = [...new Set([usual, part.sort, part.from])].filter((t) => t < part.until);
    const home = stops.filter((o) => shownAt.get(o.id)! < shownAt.get(s.id)!).length;
    let best: { stops: StopInput[]; cost: number } | null = null;
    for (let i = 0; i <= stops.length; i++)
      // In its own place it can also be left without room, rather than land somewhere else.
      for (const notBefore of i === home ? [...starts, part.until] : starts) {
        const tried = [...stops.slice(0, i), { ...s, notBefore }, ...stops.slice(i)];
        const plan = layOut({ ...input, stops: tried });
        const cost =
          plan.issues.reduce(
            (sum, x) =>
              // between two problems, the one on the stop that can still move says more
              sum +
              (HARD.has(x.kind)
                ? x.activityId === s.id
                  ? 10_000
                  : 10_100
                : x.kind === 'RUNS_OVER'
                  ? 150
                  : 30),
            0,
          ) +
          plan.travelMinutes +
          (plan.span?.until ?? 0) / 2 +
          // the very start of the part (06:00, noon) only when nothing later fits
          (notBefore === part.from && part.from < part.sort ? 100 : 0) +
          (keepOrder ? Math.abs(i - home) * MOVED : 0);
        if (!best || cost < best.cost) best = { stops: tried, cost };
      }
    stops = best!.stops;
  }
  return { ...input, stops };
}

/**
 * Lays the day out in its order: each stop starts at its set time, or as soon as the group can
 * get there (waiting for opening time); one with a part of the day goes where it fits in that
 * part. Then checks it.
 */
export function planDay(input: DayInput): DayPlan {
  return layOut(placeFlexible(input, true));
}

/**
 * How long the stop at `i`, starting at `start` in its part of the day, can count for. A typical
 * length is only a guess, so it gives way to the end of the part, the next timed stop or booking,
 * and shares the room left with the plans after it in the same part: a guess never makes a clash.
 */
function flexibleMinutes(input: DayInput, i: number, start: number): number {
  const s = input.stops[i]!;
  const typical = lengthOf(s).minutes;
  if (s.durationMinutes !== null) return typical;
  let until = partMinutes(s.partOfDay!).until;
  let sharing = 1;
  let taken = 0;
  let travel = 0;
  let point = s.point;
  for (const next of input.stops.slice(i + 1)) {
    if (point !== null && next.point !== null && point !== next.point)
      travel += input.travel(point, next.point)?.minutes ?? 0;
    point = next.point;
    if (next.startTime) {
      until = Math.min(until, toMinutes(next.startTime));
      break;
    }
    if (next.partOfDay !== s.partOfDay) break;
    if (next.durationMinutes === null) sharing++;
    else taken += next.durationMinutes;
  }
  for (const b of input.blocks ?? []) if (b.from >= start) until = Math.min(until, b.from);
  const room = Math.floor((until - start - taken - travel) / sharing);
  return Math.min(typical, Math.max(room - (room % 15), SHORT_VISIT));
}

function layOut(input: DayInput): DayPlan {
  const pace = PACE[input.pace];
  const locale = input.locale ?? 'en';
  const t = textFor(locale).plan;
  const stops: PlannedStop[] = [];
  const issues: Issue[] = [];
  let cursor: number | null = null;
  let prevPoint = input.anchor;
  let prevTitle: string | null = null;
  let travelMinutes = 0;
  let estimated = false;
  const earliest = Math.max(input.leaveAt ?? pace.dayStart, input.from?.at ?? 0);

  for (const [i, s] of input.stops.entries()) {
    const travel =
      prevPoint !== null && s.point !== null && prevPoint !== s.point
        ? input.travel(prevPoint, s.point)
        : null;
    if (travel) {
      travelMinutes += travel.minutes;
      estimated ||= travel.estimated;
    }
    const length = lengthOf(s);
    let minutes = length.minutes;
    let start: number;
    if (s.startTime) {
      start = toMinutes(s.startTime);
      if (cursor !== null && prevTitle) {
        if (start < cursor) {
          issues.push({
            kind: 'OVERLAP',
            activityId: s.id,
            message: t.startsBefore(prevTitle, hhmm(cursor)),
          });
        } else if (travel && cursor + travel.minutes > start + 5) {
          issues.push({
            kind: 'TIGHT',
            activityId: s.id,
            message: t.tight(legText(travel, locale), prevTitle, duration(start - cursor, locale)),
          });
        }
      }
    } else if (s.partOfDay) {
      const part = partMinutes(s.partOfDay);
      const ready = (cursor ?? input.from?.at ?? 0) + (travel?.minutes ?? 0);
      start = Math.max(ready, s.notBefore ?? part.from);
      if (input.now != null && input.now < part.until)
        start = Math.max(start, quarterAfter(input.now));
      if (s.hours) start = openingAtOrAfter(s.hours, input.weekday, start);
      // It can wait for a booked event to end.
      minutes = flexibleMinutes(input, i, start);
      for (const b of [...(input.blocks ?? [])].sort((x, y) => x.from - y.from))
        if (start < b.until && b.from < start + minutes && b.until < part.until) {
          start = b.until;
          minutes = flexibleMinutes(input, i, start);
        }
      if (start >= part.until) {
        issues.push({
          kind: 'OUTSIDE_WINDOW',
          activityId: s.id,
          message: t.noRoom[s.partOfDay],
        });
        // It takes no time from the others, and stays where the day shows it.
        stops.push({
          id: s.id,
          start: part.until,
          end: part.until,
          durationMinutes: length.minutes,
          durationEstimated: length.estimated,
          travel: null,
        });
        if (travel) travelMinutes -= travel.minutes;
        continue;
      }
      if (!length.estimated && start + minutes > part.until)
        issues.push({
          kind: 'RUNS_OVER',
          activityId: s.id,
          message: t.runsOver[s.partOfDay],
        });
    } else {
      const ready =
        cursor === null ? earliest + (travel?.minutes ?? 0) : cursor + (travel?.minutes ?? 0);
      start = s.hours ? openingAtOrAfter(s.hours, input.weekday, ready) : ready;
    }
    const end = start + minutes;
    if (travel && travel.minutes > pace.longLeg)
      issues.push({
        kind: 'LONG_TRAVEL',
        activityId: s.id,
        message: t.longTravel(legText(travel, locale), prevTitle),
      });
    if (s.hours) {
      const why = closedReason(s.hours, input.weekday, start, end, locale);
      if (why)
        issues.push({
          kind: 'CLOSED',
          activityId: s.id,
          message: isFlexible(s) ? why : t.closed(why, hhmm(start), hhmm(end)),
        });
    }
    if (input.from && start < input.from.at)
      issues.push({
        kind: 'OUTSIDE_WINDOW',
        activityId: s.id,
        message: t.beforeFree(input.from.reason),
      });
    if (input.until && end > input.until.at)
      issues.push({
        kind: 'OUTSIDE_WINDOW',
        activityId: s.id,
        message: t.tooLate(input.until.reason),
      });
    if (!s.fixed)
      for (const b of input.blocks ?? [])
        if (start < b.until && b.from < end)
          issues.push({
            kind: 'BOOKING_CLASH',
            activityId: s.id,
            message: t.clashes(b.title, hhmm(b.from), hhmm(b.until)),
          });
    stops.push({
      id: s.id,
      start,
      end,
      durationMinutes: length.minutes,
      durationEstimated: length.estimated,
      travel,
    });
    cursor = Math.max(cursor ?? 0, end);
    if (s.point !== null) prevPoint = s.point;
    else prevPoint = null; // somewhere we can't locate: the next leg is unknown
    prevTitle = s.title;
  }

  const backToStay =
    input.anchor !== null && prevPoint !== null && prevPoint !== input.anchor
      ? input.travel(prevPoint, input.anchor)
      : null;
  if (backToStay) estimated ||= backToStay.estimated;

  const span = stops.length
    ? { from: Math.min(...stops.map((s) => s.start)), until: Math.max(...stops.map((s) => s.end)) }
    : null;
  // Nobody said when a part of the day starts, so the hours below are only from the other stops.
  const timed = stops.filter((_, i) => !isFlexible(input.stops[i]!));
  const startsAt = timed.length ? Math.min(...timed.map((s) => s.start)) : null;
  const endsAt = timed.length ? Math.max(...timed.map((s) => s.end)) : null;

  // The whole day.
  const out =
    startsAt !== null && endsAt !== null
      ? endsAt - startsAt + (timed[0]!.travel?.minutes ?? 0) + (backToStay?.minutes ?? 0)
      : null;
  if (stops.length > pace.maxStops || (out ?? 0) > pace.budget)
    issues.push({
      kind: 'PACKED',
      activityId: null,
      message: t.packed(
        stops.length,
        out === null ? null : duration(out, locale),
        t.paces[input.pace],
      ),
    });
  if (startsAt !== null && endsAt !== null) {
    const lunch = [11 * 60 + 30, 14 * 60 + 30];
    if (startsAt <= 12 * 60 && endsAt >= 14 * 60 + 30) {
      const eats = input.stops.some((s, i) => {
        const p = stops[i]!;
        return (s.kind === 'FOOD' || s.kind === 'CAFE') && p.start < lunch[1]! && p.end > lunch[0]!;
      });
      const sorted = [...timed].sort((a, b) => a.start - b.start);
      const gap = sorted.some((p, i) => {
        const next = sorted[i + 1];
        if (!next) return false;
        const free = next.start - p.end - (next.travel?.minutes ?? 0);
        return free >= 45 && p.end < lunch[1]! - 45 && next.start > lunch[0]!;
      });
      if (!eats && !gap)
        issues.push({
          kind: 'NO_LUNCH',
          activityId: null,
          message: t.noLunch,
        });
    }
  }

  return {
    stops,
    backToStay,
    issues,
    travelMinutes: travelMinutes + (backToStay?.minutes ?? 0),
    startsAt,
    endsAt,
    span,
    travelEstimated: estimated,
  };
}

export const hardIssues = (plan: DayPlan) => plan.issues.filter((i) => HARD.has(i.kind)).length;

// ---------- arrange ----------

export interface Arrangement {
  /** The stops in their new order, with the times they'd get. */
  order: { id: string; startTime: string }[];
  plan: DayPlan;
  better: boolean;
  savedMinutes: number;
  reason: string;
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]),
  );
}

/**
 * Re-orders the day by route, starting and ending at the stay, and gives each stop a time.
 * Stops that stand for a booking keep their time and slot, and so do stops without a place
 * (we can't know where they are). Stops with a part of the day stay in it, without a time, and go
 * where they fit around the new order. Never returns an arrangement with more travel, a later end or
 * more hard problems than the day has now.
 */
export function arrangeDay(input: DayInput): Arrangement {
  const now = placeFlexible(input, true);
  const before = layOut(now);
  const flexible = input.stops.filter(isFlexible);
  const others = input.stops.filter((s) => !isFlexible(s));
  const locale = input.locale ?? 'en';
  const t = textFor(locale).plan;
  const keep = (s: StopInput) => s.fixed || s.point === null;
  const slots = others.flatMap((s, i) => (keep(s) ? [] : [i]));
  const movable = slots.map((i) => others[i]!);

  const same = (reason: string): Arrangement => ({
    order: before.stops.map((p) => ({ id: p.id, startTime: hhmm(p.start) })),
    plan: before,
    better: false,
    savedMinutes: 0,
    reason,
  });
  if (movable.length < 2) return same(t.nothingToOrder);

  // Keep the day's start: leave the stay when the group does now.
  const leaveAt =
    before.span !== null ? before.span.from - (before.stops[0]?.travel?.minutes ?? 0) : null;
  const build = (order: StopInput[]): StopInput[] => {
    const stops = [...others];
    slots.forEach((slot, i) => (stops[slot] = order[i]!));
    // Every stop that isn't a booking gets a new time, so the board shows the new order.
    return [...stops.map((s) => (s.fixed ? s : { ...s, startTime: null })), ...flexible];
  };
  const score = (plan: DayPlan) =>
    hardIssues(plan) * 10_000 + plan.travelMinutes * 10 + (plan.span?.until ?? 0) / 100;
  const search = (leave: number | null) => {
    const tryOrder = (order: StopInput[]) => {
      const day = placeFlexible({ ...input, stops: build(order), leaveAt: leave }, false);
      return { order, stops: day.stops, plan: layOut(day) };
    };
    let best = tryOrder(movable);
    const consider = (order: StopInput[]) => {
      const r = tryOrder(order);
      if (score(r.plan) < score(best.plan)) best = r;
    };
    // Placing flexible stops tries every slot again for each order, so fewer orders are affordable.
    if (movable.length <= (flexible.length ? 5 : 7)) {
      for (const p of permutations(movable)) consider(p);
    } else {
      // Too many to try every order: improve by reversing stretches (2-opt) until nothing helps.
      let improved = true;
      while (improved) {
        improved = false;
        for (let i = 0; i < best.order.length - 1; i++)
          for (let j = i + 1; j < best.order.length; j++) {
            const o = best.order;
            const was = score(best.plan);
            consider([...o.slice(0, i), ...o.slice(i, j + 1).reverse(), ...o.slice(j + 1)]);
            if (score(best.plan) < was) improved = true;
          }
      }
    }
    return best;
  };

  let best = search(leaveAt);
  // Starting at the pace's usual time is tried only to fix something (a place that closes early).
  const usual = PACE[input.pace].dayStart;
  if (hardIssues(best.plan) > 0 && leaveAt !== null && usual < leaveAt) {
    const earlier = search(usual);
    if (hardIssues(earlier.plan) < hardIssues(best.plan)) best = earlier;
  }

  // The window check uses the real constraint, not the shifted start.
  const plan = layOut({
    ...input,
    stops: best.stops.map((s, i) =>
      s.fixed || isFlexible(s) ? s : { ...s, startTime: hhmm(best.plan.stops[i]!.start) },
    ),
  });
  const saved = before.travelMinutes - plan.travelMinutes;
  const fewerProblems = hardIssues(plan) < hardIssues(before);
  const noWorse =
    hardIssues(plan) <= hardIssues(before) &&
    (fewerProblems || (saved >= 3 && (plan.span?.until ?? 0) <= (before.span?.until ?? 0)));
  const sameOrder = best.stops.every((s, i) => s.id === now.stops[i]!.id);
  if (!noWorse || (sameOrder && !fewerProblems)) return same(t.alreadyGood);
  return {
    order: plan.stops.map((p) => ({ id: p.id, startTime: hhmm(p.start) })),
    plan,
    better: true,
    savedMinutes: Math.max(0, saved),
    reason: fewerProblems
      ? t.fixes(
          t.problems(hardIssues(before) - hardIssues(plan)),
          saved > 0 ? duration(saved, locale) : null,
        )
      : t.saves(duration(saved, locale)),
  };
}

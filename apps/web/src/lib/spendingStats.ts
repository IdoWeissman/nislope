/**
 * Spending stats rules shared by the web and the phone app (rules §2 · 05 · Spending stats): the
 * day chart's bars and scale, what each bar reads, the collapsed line, the budget per day that
 * Average per day sits beside, and what the average leaves out. Amounts come from the API; nothing here adds money up.
 */
import { categoryLabel } from './expenseFilters';
import { formatDay, formatMoney, toNumber } from './format';
import { getLocale, intlLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';

const st = () => messagesFor().expenses.stats;

/** A day's or Before / After's spending as the API sends it (decimal strings). */
export interface ChartBucket {
  counted: string;
  leftOut: string;
}

/** The parts of a tab's `SpendingStats` the day chart draws. */
export interface ChartDays {
  byDay: (ChartBucket & { day: string })[];
  before: ChartBucket | null;
  after: ChartBucket | null;
  budgetPerDay: string | null;
  today: string;
}

export interface DayBar {
  /** The trip day ("YYYY-MM-DD"), or "before" / "after". */
  key: string;
  /** What the bar is, for screen readers ("Mon, Mar 1", "Before the trip"). */
  name: string;
  /** Under the bar ("1", "Before"). */
  label: string;
  counted: number;
  leftOut: number;
  /** A trip day (not Before / After the trip). */
  tripDay: boolean;
  today: boolean;
  /** A trip day after today (its spending is booked ahead). */
  future: boolean;
  /** Of the plot's height, 0 to 1. */
  height: number;
  /** A Before / After bar taller than the plot, drawn at full height with its amount written. */
  capped: boolean;
}

export interface DayChartModel {
  bars: DayBar[];
  /** The day the chart opens on: today, the last day after the trip, the first before it. */
  focus: string;
  /**
   * Where today's share of the budget (the Budget card's "€X a day for the N days left") sits on
   * today's bar, 0 to 1; null without a budget or when no bar is today.
   */
  todayShare: number | null;
  anyLeftOut: boolean;
}

/**
 * The day chart: a bar per trip day with Before / After the trip at the ends. The scale is the
 * tallest trip day or today’s share, so a big booking made before the trip can't flatten the
 * trip days; a Before / After bar taller than that is capped at full height. There is no
 * whole-trip budget line: the one budget mark is today's share of what's left, so the chart
 * can't read "on pace" beside a Left today below zero.
 */
export function dayChart(stats: ChartDays, todayShare?: string | null): DayChartModel {
  const outside = (key: string, name: string, label: string, b: ChartBucket | null) =>
    b
      ? [
          {
            key,
            name,
            label,
            counted: toNumber(b.counted),
            leftOut: toNumber(b.leftOut),
            tripDay: false,
            today: false,
            future: false,
          },
        ]
      : [];
  const raw = [
    ...outside('before', st().beforeTrip, st().before, stats.before),
    ...stats.byDay.map((d) => ({
      key: d.day,
      name:
        d.day === stats.today
          ? st().todayDay(formatDay(d.day))
          : d.day > stats.today
            ? st().toCome(formatDay(d.day))
            : formatDay(d.day),
      label: String(Number(d.day.slice(8, 10))),
      counted: toNumber(d.counted),
      leftOut: toNumber(d.leftOut),
      tripDay: true,
      today: d.day === stats.today,
      future: d.day > stats.today,
    })),
    ...outside('after', st().afterTrip, st().after, stats.after),
  ];
  const shareAmount = todayShare == null || !raw.some((b) => b.today) ? null : toNumber(todayShare);
  const top = Math.max(
    1,
    shareAmount ?? 0,
    ...raw.filter((b) => b.tripDay).map((b) => b.counted + b.leftOut),
  );
  const first = stats.byDay[0]?.day ?? '';
  const last = stats.byDay[stats.byDay.length - 1]?.day ?? '';
  return {
    bars: raw.map((b) => {
      const spent = b.counted + b.leftOut;
      return { ...b, height: Math.min(1, spent / top), capped: spent > top };
    }),
    focus: stats.today > last ? last : stats.today < first ? first : stats.today,
    todayShare: shareAmount === null ? null : Math.max(0, shareAmount) / top,
    anyLeftOut: raw.some((b) => b.leftOut > 0),
  };
}

/**
 * "Left today −€22.20": the Budget card's verdict, repeated in the stats. The amount is held
 * together (no-break spaces, a word joiner after the minus) so it never wraps inside. Null
 * without one.
 */
export function leftTodayText(leftToday: string | null | undefined, currency: string) {
  if (leftToday == null) return null;
  return st().leftToday(formatMoney(toNumber(leftToday), currency).replace('−', '−\u2060'));
}

/**
 * What a bar reads (its name, and the readout above the chart): the amount and any part left out
 * of the budget. No verdict of its own against the budget per day: today's bar repeats the Budget
 * card's Left today (the tab's `leftToday`), the one judgement on the budget, so the chart and the
 * card can't disagree.
 */
export function barReads(bar: DayBar, currency: string, leftToday?: string | null): string {
  const money = (n: number) => formatMoney(n, currency);
  const spent = bar.counted + bar.leftOut;
  let text = spent === 0 ? st().nothingSpent(bar.name) : st().spent(bar.name, money(spent));
  if (bar.leftOut > 0) text += st().ofWhichLeftOut(money(bar.leftOut));
  const verdict = bar.today ? leftTodayText(leftToday, currency) : null;
  return verdict ? `${text} · ${verdict}` : text;
}

/**
 * The readout above the chart, two lines so it holds still as days are chosen: the day and its
 * amount, then the part left out of the budget and, for today, its share of what's left and the
 * Budget card's Left today (each held together), or null.
 */
export function dayReadout(
  bar: DayBar,
  currency: string,
  leftToday?: string | null,
  todayShare?: string | null,
): { main: string; detail: string | null } {
  const money = (n: number) => formatMoney(n, currency);
  const spent = bar.counted + bar.leftOut;
  const main = spent === 0 ? st().nothingSpent(bar.name) : st().spent(bar.name, money(spent));
  const parts: string[] = [];
  if (bar.leftOut > 0) parts.push(st().leftOut(money(bar.leftOut)));
  if (bar.today && todayShare != null) parts.push(st().todayShare(money(toNumber(todayShare))));
  const verdict = bar.today ? leftTodayText(leftToday, currency) : null;
  if (verdict) parts.push(verdict);
  return { main, detail: parts.length ? parts.join(' · ') : null };
}

/**
 * The budget over every trip day, under one name wherever it shows (beside Average per day and
 * in the day chart's key). "whole trip" sets it apart from the Budget card's daily share of what
 * is left. A plain figure, not a verdict. Null without a budget.
 */
export function budgetPerDayLine(
  budgetPerDay: string | null,
  currency: string,
  mine: boolean,
): string | null {
  if (budgetPerDay === null) return null;
  const amount = formatMoney(toNumber(budgetPerDay), currency);
  return st().budgetPerDay(mine, amount);
}

/** Budget spending Average per day doesn't include (the API's `notInAverage`). */
export interface NotInAverage {
  beforeTrip: string;
  laterDays: string;
  afterTrip: string;
}

/**
 * "Mar 1–3", "Mar 30–Apr 2" or "Mar 1" for a run of trip days ("YYYY-MM-DD"), held together
 * (no-break spaces, a word joiner after the dash) so it never wraps inside.
 */
function dayRange(first: string, last: string): string {
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale(), { timeZone: 'UTC', ...opts })
      .format(new Date(`${d}T00:00:00Z`))
      .replace(' ', '\u00a0');
  const start = fmt(first, { month: 'short', day: 'numeric' });
  if (first === last) return start;
  // Hebrew puts the month after the day: "19–21 בדצמ׳".
  if (getLocale() === 'he') {
    const oneMonth = first.slice(0, 7) === last.slice(0, 7);
    const tail = fmt(last, { month: 'short', day: 'numeric' });
    return oneMonth ? `${Number(first.slice(8, 10))}–\u2060${tail}` : `${start}–\u2060${tail}`;
  }
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `${start}–\u2060${fmt(last, sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`;
}

/**
 * The two short lines under Average per day: what it counts, with the trip days it covers
 * ("Spending in the budget over 3 trip days so far (Dec 19–21)"), and the budget spending it
 * leaves out that Left today counts ("Not in it: €200.00 before the trip · €163.70 booked for
 * later days"), null when nothing is left out.
 */
export function averageNote(
  stats: Pick<ChartDays, 'byDay' | 'today'> & { notInAverage: NotInAverage },
  currency: string,
): { basis: string; notIn: string | null } {
  const days = stats.byDay.map((d) => d.day);
  const last = days[days.length - 1] ?? '';
  const over = stats.today > last;
  const covered = over ? days : days.filter((d) => d <= stats.today);
  const n = covered.length;
  const range = n ? ` (${dayRange(covered[0]!, covered[n - 1]!)})` : '';
  const basis = over ? st().overAll(n, range) : st().soFar(n, range);
  const parts = (
    [
      [stats.notInAverage.beforeTrip, st().notBefore],
      [stats.notInAverage.laterDays, st().notLater],
      [stats.notInAverage.afterTrip, st().notAfter],
    ] as const
  )
    .filter(([amount]) => toNumber(amount) > 0)
    .map(([amount, where]) => where(formatMoney(toNumber(amount), currency)));
  return { basis, notIn: parts.length ? st().notIn(parts.join(' · ')) : null };
}

/**
 * What the collapsed section says. While the trip is on it leads with the Budget card's Left
 * today (the one verdict, `over` when it's below zero) and then the pace; otherwise the top
 * category. No budget per day here: that whole-trip figure only invites a second verdict.
 */
export function statsSummary(
  stats: ChartDays & {
    averagePerDay: string | null;
    byCategory: { category: string; percent: number }[];
  },
  currency: string,
  leftToday?: string | null,
): { verdict: string | null; over: boolean; text: string } {
  const last = stats.byDay[stats.byDay.length - 1]?.day ?? '';
  if (stats.averagePerDay !== null && stats.today <= last) {
    return {
      verdict: leftTodayText(leftToday, currency),
      over: leftToday != null && toNumber(leftToday) < 0,
      text: st().aDaySoFar(formatMoney(toNumber(stats.averagePerDay), currency)),
    };
  }
  const top = stats.byCategory[0];
  return {
    verdict: null,
    over: false,
    text: top ? st().mostOn(categoryLabel(top.category), top.percent) : '',
  };
}

/** "€640.00 of the €2,120.00 is left out of the budget", or null when nothing is. */
export function leftOutNote(leftOut: string, total: string, currency: string): string | null {
  const amount = toNumber(leftOut);
  if (amount <= 0) return null;
  const whole = formatMoney(toNumber(total), currency);
  return st().leftOutOf(formatMoney(amount, currency), whole);
}

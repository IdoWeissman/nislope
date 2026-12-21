/**
 * Spending stats rules shared by the web and the phone app (rules §2 · 05 · Spending stats): the
 * day chart's bars and scale, what each bar reads, the collapsed line, the budget per day that
 * Average per day sits beside, and what the average leaves out. Amounts come from the API; nothing here adds money up.
 */
import { categoryLabel } from './expenseFilters';
import { formatDay, formatMoney, toNumber } from './format';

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
  /** A trip day (the budget line only judges those). */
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
  /** The budget line's height, 0 to 1, or null without a budget. */
  line: number | null;
  anyLeftOut: boolean;
}

/**
 * The day chart: a bar per trip day with Before / After the trip at the ends. The scale is the
 * tallest trip day or the budget line, so a big booking made before the trip can't flatten the
 * trip days; a Before / After bar taller than that is capped at full height.
 */
export function dayChart(stats: ChartDays): DayChartModel {
  const outside = (key: string, name: string, b: ChartBucket | null) =>
    b
      ? [
          {
            key,
            name,
            label: name.split(' ')[0]!,
            counted: toNumber(b.counted),
            leftOut: toNumber(b.leftOut),
            tripDay: false,
            today: false,
            future: false,
          },
        ]
      : [];
  const raw = [
    ...outside('before', 'Before the trip', stats.before),
    ...stats.byDay.map((d) => ({
      key: d.day,
      name:
        d.day === stats.today
          ? `Today, ${formatDay(d.day)}`
          : d.day > stats.today
            ? `${formatDay(d.day)}, still to come`
            : formatDay(d.day),
      label: String(Number(d.day.slice(8, 10))),
      counted: toNumber(d.counted),
      leftOut: toNumber(d.leftOut),
      tripDay: true,
      today: d.day === stats.today,
      future: d.day > stats.today,
    })),
    ...outside('after', 'After the trip', stats.after),
  ];
  const lineAmount = stats.budgetPerDay === null ? null : toNumber(stats.budgetPerDay);
  const top = Math.max(
    1,
    lineAmount ?? 0,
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
    line: lineAmount === null ? null : lineAmount / top,
    anyLeftOut: raw.some((b) => b.leftOut > 0),
  };
}

/**
 * "Left today −€22.20": the Budget card's verdict, repeated in the stats. The amount is held
 * together (a word joiner after the minus, a no-break space before it) so it never wraps as
 * "−" / "€22.20". Null without one.
 */
export function leftTodayText(leftToday: string | null | undefined, currency: string) {
  if (leftToday == null) return null;
  return `Left today\u00a0${formatMoney(toNumber(leftToday), currency).replace('−', '−\u2060')}`;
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
  let text = spent === 0 ? `${bar.name}: nothing spent` : `${bar.name}: ${money(spent)}`;
  if (bar.leftOut > 0) text += `, of which ${money(bar.leftOut)} left out of the budget`;
  const verdict = bar.today ? leftTodayText(leftToday, currency) : null;
  return verdict ? `${text} · ${verdict}` : text;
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
  return `${mine ? 'Your budget' : 'Budget'} per day, whole trip: ${amount}`;
}

/** Budget spending Average per day doesn't include (the API's `notInAverage`). */
export interface NotInAverage {
  beforeTrip: string;
  laterDays: string;
  afterTrip: string;
}

/**
 * The one line under Average per day: what it counts and, in the same sentence, the budget
 * spending it leaves out that Left today counts, so the two square up: "Spending in the budget,
 * over the trip days so far, not counting €200.00 before the trip or €163.70 booked for later days".
 */
export function averageNote(
  stats: Pick<ChartDays, 'byDay' | 'today'> & { notInAverage: NotInAverage },
  currency: string,
): string {
  const last = stats.byDay[stats.byDay.length - 1]?.day ?? '';
  const basis = `Spending in the budget, over ${stats.today > last ? 'every trip day' : 'the trip days so far'}`;
  const n = stats.notInAverage;
  const parts = [
    [n.beforeTrip, 'before the trip'],
    [n.laterDays, 'booked for later days'],
    [n.afterTrip, 'after the trip'],
  ]
    .filter(([amount]) => toNumber(amount!) > 0)
    .map(([amount, where]) => `${formatMoney(toNumber(amount!), currency)} ${where}`);
  if (!parts.length) return basis;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}` : parts[0];
  return `${basis}, not counting ${list}`;
}

/**
 * What the collapsed section says: while the trip is on, the pace, the budget per day and the
 * Budget card's Left today; otherwise the top category.
 */
export function statsSummary(
  stats: ChartDays & {
    averagePerDay: string | null;
    byCategory: { category: string; percent: number }[];
  },
  currency: string,
  mine: boolean,
  leftToday?: string | null,
): string {
  const last = stats.byDay[stats.byDay.length - 1]?.day ?? '';
  if (stats.averagePerDay !== null && stats.today <= last) {
    const parts = [`${formatMoney(toNumber(stats.averagePerDay), currency)} a day so far`];
    if (stats.budgetPerDay !== null) {
      const plan = formatMoney(toNumber(stats.budgetPerDay), currency);
      parts.push(`${mine ? 'your budget' : 'budget'} ${plan} a day`);
    }
    const verdict = leftTodayText(leftToday, currency);
    if (verdict) parts.push(verdict);
    return parts.join(' · ');
  }
  const top = stats.byCategory[0];
  return top ? `Most on ${categoryLabel(top.category)}, ${top.percent}%` : '';
}

/** "€640.00 of the €2,120.00 is left out of the budget", or null when nothing is. */
export function leftOutNote(leftOut: string, total: string, currency: string): string | null {
  const amount = toNumber(leftOut);
  if (amount <= 0) return null;
  const whole = formatMoney(toNumber(total), currency);
  return `${formatMoney(amount, currency)} of the ${whole} is left out of the budget`;
}

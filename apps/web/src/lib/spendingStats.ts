/**
 * Spending stats rules shared by the web and the phone app (rules §2 · 05 · Spending stats): the
 * day chart's bars and scale, what each bar reads, the collapsed line, and how Average per day
 * is set against the plan. Amounts come from the API; nothing here adds money up.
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

/** What a bar reads to a screen reader: its amount, any left-out part, and against the line. */
export function barReads(bar: DayBar, budgetPerDay: string | null, currency: string): string {
  const money = (n: number) => formatMoney(n, currency);
  const spent = bar.counted + bar.leftOut;
  if (spent === 0) return `${bar.name}: nothing spent`;
  let text = `${bar.name}: ${money(spent)}`;
  if (bar.leftOut > 0) text += `, of which ${money(bar.leftOut)} left out of the budget`;
  if (bar.tripDay && budgetPerDay !== null) {
    const line = toNumber(budgetPerDay);
    text +=
      bar.counted > line
        ? ', over the line'
        : bar.counted < line
          ? ', under the line'
          : ', on the line';
  }
  return text;
}

/**
 * The plan Average per day is set beside: the budget shared over every trip day. A plain figure,
 * not a verdict, so it never argues with the Budget card's Left today. Null without a budget.
 */
export function averagePlan(
  budgetPerDay: string | null,
  currency: string,
  mine: boolean,
): string | null {
  if (budgetPerDay === null) return null;
  return `${mine ? 'Your plan' : 'Plan'}: ${formatMoney(toNumber(budgetPerDay), currency)} a day`;
}

/** The day chart's legend for the budget line ("Your budget line" on Mine). */
export function lineLegend(budgetPerDay: string, currency: string, mine: boolean): string {
  return `${mine ? 'Your budget line' : 'Budget line'}: ${formatMoney(toNumber(budgetPerDay), currency)} a day`;
}

/** What the collapsed section says: the pace while the trip is on, else the top category. */
export function statsSummary(
  stats: ChartDays & {
    averagePerDay: string | null;
    byCategory: { category: string; percent: number }[];
  },
  currency: string,
  mine: boolean,
): string {
  const last = stats.byDay[stats.byDay.length - 1]?.day ?? '';
  if (stats.averagePerDay !== null && stats.today <= last) {
    const pace = `${formatMoney(toNumber(stats.averagePerDay), currency)} a day so far`;
    if (stats.budgetPerDay === null) return pace;
    const plan = formatMoney(toNumber(stats.budgetPerDay), currency);
    return `${pace} · ${mine ? 'your plan' : 'plan'} ${plan}`;
  }
  const top = stats.byCategory[0];
  return top ? `Most on ${categoryLabel(top.category)}, ${top.percent}%` : '';
}

/** "€640.00 of it left out of the budget", or null when nothing is. */
export function leftOutNote(leftOut: string, currency: string): string | null {
  const amount = toNumber(leftOut);
  return amount > 0 ? `${formatMoney(amount, currency)} of it left out of the budget` : null;
}

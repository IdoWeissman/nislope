import { daysBetween } from './time.js';

/** One expense on a tab, as the stats count it: its day, trip-currency cents and category. */
export interface StatsExpense {
  /** "YYYY-MM-DD", the day it was spent in the trip's time zone. */
  day: string;
  /** What it counts as on the tab (the whole expense on Group, the viewer's share on Mine). */
  cents: number;
  category: string;
  /** False when it's left out of the budget: it still counts as spending, but not against the budget. */
  countsForBudget: boolean;
}

export interface StatsInput {
  /** The tab's spending, settlements already left out. */
  expenses: StatsExpense[];
  /** The trip's first and last day and today, as "YYYY-MM-DD" (today in the trip's time zone). */
  startDate: string;
  endDate: string;
  today: string;
  /** The tab's budget (the group's on Group, the viewer's Personal budget on Mine), or null. */
  budgetCents: number | null;
}

export interface CategorySpending {
  category: string;
  cents: number;
  /** Of the tab's whole spending (left-out expenses included), rounded to a whole percent. */
  percent: number;
}

/** Spending in one bucket (a trip day, Before or After the trip): what counts against the budget, and what's left out of it. */
export interface SpendingBucket {
  countedCents: number;
  leftOutCents: number;
}

/** One trip day's bucket. */
export interface DaySpending extends SpendingBucket {
  /** "YYYY-MM-DD". */
  day: string;
}

export interface SpendingStats {
  totalCents: number;
  /** Every category, biggest first. */
  byCategory: CategorySpending[];
  /** One entry per trip day, first to last, spent or not. */
  byDay: DaySpending[];
  /** Spending dated before the first trip day / after the last, or null when there's none. */
  before: SpendingBucket | null;
  after: SpendingBucket | null;
  /** The budget line: the budget over every trip day, rounded down. Null without a budget. */
  budgetPerDayCents: number | null;
  /**
   * Average per day: counted spending on trip days from the first day up to today (today
   * included), over those days, rounded to the cent. Every trip day once the trip is over; null
   * before it starts. Left-out expenses and Before/After spending never count.
   */
  averagePerDayCents: number | null;
  /**
   * How far the average is over the budget line (negative: under it), so clients only format it.
   * Null when there's no average or no line.
   */
  averageVsBudgetCents: number | null;
  /** Today in the trip's time zone, where the day chart opens. */
  today: string;
}

/**
 * Where a tab's money went (the API's `SpendingStats`). Pure, like `budgetStatus`: the resolver
 * picks the tab's expenses (Group: shared ones whole; Mine: the viewer's share) and this sums them.
 */
export function spendingStats({
  expenses,
  startDate,
  endDate,
  today,
  budgetCents,
}: StatsInput): SpendingStats {
  const totals = new Map<string, number>();
  let totalCents = 0;
  for (const e of expenses) {
    totals.set(e.category, (totals.get(e.category) ?? 0) + e.cents);
    totalCents += e.cents;
  }
  const byCategory = [...totals]
    .map(([category, cents]) => ({
      category,
      cents,
      percent: totalCents > 0 ? Math.round((cents * 100) / totalCents) : 0,
    }))
    .sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category));
  const tripDays = daysBetween(startDate, endDate) + 1;
  const byDay: DaySpending[] = Array.from({ length: tripDays }, (_, i) => ({
    day: addDays(startDate, i),
    countedCents: 0,
    leftOutCents: 0,
  }));
  const before: SpendingBucket = { countedCents: 0, leftOutCents: 0 };
  const after: SpendingBucket = { countedCents: 0, leftOutCents: 0 };
  for (const e of expenses) {
    const bucket =
      e.day < startDate ? before : e.day > endDate ? after : byDay[daysBetween(startDate, e.day)];
    if (!bucket) continue;
    if (e.countsForBudget) bucket.countedCents += e.cents;
    else bucket.leftOutCents += e.cents;
  }
  const daysSoFar = Math.min(tripDays, daysBetween(startDate, today) + 1);
  const averagePerDayCents =
    daysSoFar > 0
      ? Math.round(
          byDay.slice(0, daysSoFar).reduce((sum, d) => sum + d.countedCents, 0) / daysSoFar,
        )
      : null;
  const budgetPerDayCents = budgetCents === null ? null : Math.floor(budgetCents / tripDays);
  const orNull = (b: SpendingBucket) => (b.countedCents || b.leftOutCents ? b : null);
  return {
    totalCents,
    byCategory,
    byDay,
    before: orNull(before),
    after: orNull(after),
    budgetPerDayCents,
    averagePerDayCents,
    averageVsBudgetCents:
      averagePerDayCents === null || budgetPerDayCents === null
        ? null
        : averagePerDayCents - budgetPerDayCents,
    today,
  };
}

const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

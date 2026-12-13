import { daysBetween } from './time.js';

export interface BudgetInput {
  budgetCents: number;
  /** Spending that counts against the budget (no settlements): its day and trip-currency cents. */
  spending: { day: string; cents: number }[];
  /** The trip's first and last day and today, as "YYYY-MM-DD" (today in the trip's time zone). */
  startDate: string;
  endDate: string;
  today: string;
}

export interface BudgetStatus {
  totalCents: number;
  spentCents: number;
  remainingCents: number;
  daysLeft: number;
  perDayCents: number | null;
  leftTodayCents: number | null;
}

/**
 * The budget against the spending, TravelSpend-style: what's left before today is shared out over
 * the days that remain (today included), and today's spending comes off today's share. Before the
 * trip every day is still ahead; after it there's no daily figure. Shares round down, so following
 * them never overspends.
 */
export function budgetStatus({
  budgetCents,
  spending,
  startDate,
  endDate,
  today,
}: BudgetInput): BudgetStatus {
  const spentCents = spending.reduce((a, s) => a + s.cents, 0);
  const remainingCents = budgetCents - spentCents;
  const tripDays = daysBetween(startDate, endDate) + 1;
  const status = { totalCents: budgetCents, spentCents, remainingCents };

  if (today > endDate) return { ...status, daysLeft: 0, perDayCents: null, leftTodayCents: null };
  const during = today >= startDate;
  const daysLeft = during ? daysBetween(today, endDate) + 1 : tripDays;
  const todayCents = during
    ? spending.filter((s) => s.day === today).reduce((a, s) => a + s.cents, 0)
    : 0;
  // What was left this morning, before anything spent today.
  const pool = remainingCents + todayCents;
  if (pool <= 0) return { ...status, daysLeft, perDayCents: null, leftTodayCents: null };
  const perDayCents = Math.floor(pool / daysLeft);
  return {
    ...status,
    daysLeft,
    perDayCents,
    leftTodayCents: during ? perDayCents - todayCents : null,
  };
}

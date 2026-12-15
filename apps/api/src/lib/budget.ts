import { convertShares } from './fx.js';
import { daysBetween } from './time.js';
import type { StatsExpense } from './stats.js';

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

/** One of the viewer's expenses (from the Mine tab): its day, trip-currency amount and splits. */
export interface MyExpense {
  day: string;
  /** The expense in the trip's currency. */
  tripCents: number;
  personal: boolean;
  category: string;
  excludeFromBudget: boolean;
  /** Each member's share, in the expense's own currency. */
  shares: { userId: string; cents: number }[];
}

export interface MyCosts {
  /** The viewer's personal expenses, in the trip's currency. */
  personalCents: number;
  /** The viewer's share of shared expenses, in the trip's currency. */
  groupShareCents: number;
  /** What counts against the viewer's personal budget (expenses left out of the budget aren't). */
  spending: { day: string; cents: number }[];
  /** What each expense costs the viewer, for the Mine tab's `spendingStats` (so they match "My trip"). */
  counted: StatsExpense[];
}

/**
 * What a trip costs one member (the API's `MySpending`): their personal expenses whole plus their
 * share of shared ones, converted into the trip's currency the same way as balances. Feeds `budgetStatus` for the
 * personal budget. Settlements must already be left out.
 */
export function tallyMyCosts(expenses: MyExpense[], viewerId: string): MyCosts {
  let personalCents = 0;
  let groupShareCents = 0;
  const spending: { day: string; cents: number }[] = [];
  const counted: StatsExpense[] = [];
  for (const e of expenses) {
    const sharesTotal = e.shares.reduce((a, s) => a + s.cents, 0);
    const shares = sharesTotal === e.tripCents ? e.shares : convertShares(e.shares, e.tripCents);
    const cents = shares.find((s) => s.userId === viewerId)?.cents ?? 0;
    if (cents <= 0) continue;
    if (e.personal) personalCents += cents;
    else groupShareCents += cents;
    if (!e.excludeFromBudget) spending.push({ day: e.day, cents });
    counted.push({
      day: e.day,
      cents,
      category: e.category,
      countsForBudget: !e.excludeFromBudget,
    });
  }
  return { personalCents, groupShareCents, spending, counted };
}

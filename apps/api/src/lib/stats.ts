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
}

export interface CategorySpending {
  category: string;
  cents: number;
  /** Of the tab's whole spending (left-out expenses included), rounded to a whole percent. */
  percent: number;
}

export interface SpendingStats {
  totalCents: number;
  /** Every category, biggest first. */
  byCategory: CategorySpending[];
}

/**
 * Where a tab's money went (the API's `SpendingStats`). Pure, like `budgetStatus`: the resolver
 * picks the tab's expenses (Group: shared ones whole; Mine: the viewer's share) and this sums them.
 */
export function spendingStats({ expenses }: StatsInput): SpendingStats {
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
  return { totalCents, byCategory };
}

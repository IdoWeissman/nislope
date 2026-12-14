import { formatMoney, toNumber } from './format';

/** The API's BudgetStatus figures this needs (decimal strings in the trip's currency). */
export interface BudgetFigures {
  remaining: string;
  perDay?: string | null;
  leftToday?: string | null;
}

/**
 * The budget in one line for the Overview's balance panel (rules §2 · 10): "Left today · €27.80"
 * while the trip is on, "Budget · €250.00 a day" before it, "Over budget · €120.00" once it's
 * spent. Null when there's no budget or nothing worth saying (after the trip). Shared with the app.
 */
export function budgetLine(
  budget: BudgetFigures | null | undefined,
  currency: string,
): { label: string; value: string } | null {
  if (!budget) return null;
  if (budget.leftToday != null) {
    const left = toNumber(budget.leftToday);
    return { label: 'Left today', value: formatMoney(left, currency, left < 0) };
  }
  if (budget.perDay != null) {
    return { label: 'Budget', value: `${formatMoney(toNumber(budget.perDay), currency)} a day` };
  }
  const remaining = toNumber(budget.remaining);
  if (remaining < 0) return { label: 'Over budget', value: formatMoney(-remaining, currency) };
  return null;
}

/**
 * The viewer's personal budget in one line under the group's on the Overview (rules §2 · 10):
 * "Your budget · €16.20 left today" while the trip is on, "€100.00 a day" before it, "€30.00 over"
 * once it's spent. Null without a personal budget or after the trip. Shared with the app.
 */
export function myBudgetLine(
  budget: BudgetFigures | null | undefined,
  currency: string,
): { label: string; value: string } | null {
  const line = budgetLine(budget, currency);
  if (!line) return null;
  const suffix = { 'Left today': ' left today', Budget: '', 'Over budget': ' over' }[line.label];
  return { label: 'Your budget', value: `${line.value}${suffix ?? ''}` };
}

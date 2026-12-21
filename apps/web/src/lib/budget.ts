import { formatMoney, toNumber } from './format';
import { messagesFor } from './i18n/messages';

/** The API's BudgetStatus figures this needs (decimal strings in the trip's currency). */
export interface BudgetFigures {
  remaining: string;
  perDay?: string | null;
  leftToday?: string | null;
}

/** Which of the budget's moments a line speaks of: today's share, the daily share, or overspent. */
export type BudgetLineKind = 'today' | 'daily' | 'over';

export interface BudgetLine {
  kind: BudgetLineKind;
  label: string;
  value: string;
}

/**
 * The budget in one line for the Overview's balance panel (rules §2 · 10): "Left today · €27.80"
 * while the trip is on, "Budget · €250.00 a day" before it, "Over budget · €120.00" once it's
 * spent. Null when there's no budget or nothing worth saying (after the trip). Shared with the app.
 */
export function budgetLine(
  budget: BudgetFigures | null | undefined,
  currency: string,
): BudgetLine | null {
  if (!budget) return null;
  const t = messagesFor().overview.budget;
  if (budget.leftToday != null) {
    const left = toNumber(budget.leftToday);
    return { kind: 'today', label: t.leftToday, value: formatMoney(left, currency, left < 0) };
  }
  if (budget.perDay != null) {
    return {
      kind: 'daily',
      label: t.budget,
      value: t.perDay(formatMoney(toNumber(budget.perDay), currency)),
    };
  }
  const remaining = toNumber(budget.remaining);
  if (remaining < 0)
    return { kind: 'over', label: t.over, value: formatMoney(-remaining, currency) };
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
): BudgetLine | null {
  const line = budgetLine(budget, currency);
  if (!line) return null;
  const t = messagesFor().overview.budget;
  const value =
    line.kind === 'today'
      ? t.myLeftToday(line.value)
      : line.kind === 'over'
        ? t.myOver(line.value)
        : line.value;
  return { ...line, label: t.yours, value };
}

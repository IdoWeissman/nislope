import type { SplitMethod } from '../../gql/graphql';

/** What the expense form needs from a saved expense to edit it. */
export interface EditableExpense {
  description: string;
  category: string;
  amount: string;
  currency: string;
  exchangeRate: string;
  splitMethod: SplitMethod;
  spentAt: string;
  paidBy: { id: string };
  splits: { amount: string; percent?: string | null; user: { id: string } }[];
  personal?: boolean;
  excludeFromBudget?: boolean;
}

/** "12.50" → "12.5", "40.00" → "40". */
const trim = (decimal: string) => decimal.replace(/\.?0+$/, '');

/**
 * The form's starting values for an edit: the split as it was entered (who was in an equal split,
 * the percentages or the exact amounts), the saved rate for another currency, and the split shown
 * open unless it's "everyone, equally". Percent splits saved before percentages were kept get them
 * back from the amounts.
 */
export function formFromExpense(e: EditableExpense, memberIds: string[], tripCurrency: string) {
  const total = Number(e.amount);
  const values: Record<string, string> = {};
  if (e.splitMethod !== 'EQUAL') {
    for (const s of e.splits) {
      values[s.user.id] =
        e.splitMethod === 'EXACT'
          ? s.amount
          : (s.percent ?? trim(((Number(s.amount) / total) * 100).toFixed(2)));
    }
  }
  const included = new Set(e.splits.map((s) => s.user.id));
  const everyone = memberIds.length === included.size && memberIds.every((id) => included.has(id));
  return {
    amount: e.amount,
    description: e.description,
    paidById: e.paidBy.id,
    category: e.category,
    // Expenses are saved at noon UTC on their day, so the UTC date is the day that was picked.
    date: e.spentAt.slice(0, 10),
    currency: e.currency,
    typedRate: e.currency === tripCurrency ? null : e.exchangeRate,
    method: e.splitMethod,
    included: e.splitMethod === 'EQUAL' ? included : new Set(memberIds),
    values,
    splitOpen: !(e.splitMethod === 'EQUAL' && everyone),
    excludeFromBudget: e.excludeFromBudget ?? false,
  };
}

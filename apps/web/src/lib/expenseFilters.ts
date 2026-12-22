import { formatMoney } from './format';
import { centsToDecimal, parseCents } from './money';
import { messagesFor } from './i18n/messages';

/**
 * Filters and search for the expense list (rules §2 · 05 · Filters), shared with the phone app
 * through apps/mobile/src/lib/shared.ts so both narrow the list the same way. Everything works on
 * the expenses already loaded: no extra request, and the totals stay the trip's.
 */

/** The fields a filter looks at; the web's and the app's expense rows both have them. */
export interface FilterableExpense {
  description: string;
  category: string;
  isSettlement: boolean;
  tripAmount: string;
  viewerShare: string;
  paidBy: { id: string; name: string };
}

/**
 * `category`: '' for every category. `whose`: 'all' or `paid:<userId>` (what's yours is the Mine
 * tab, not a filter).
 */
export interface ExpenseFilter {
  query: string;
  category: string;
  whose: string;
}

export const NO_FILTER: ExpenseFilter = { query: '', category: '', whose: 'all' };

/** The usual categories, in the Add expense form's order; any other comes after them. */
const USUAL = ['Food', 'Stay', 'Transport', 'Activities', 'Other'];
const SETTLEMENT = 'Settlement';

/** Recorded payments are saved with the category "Settlement"; people call them payments. */
export function categoryLabel(category: string): string {
  const labels = messagesFor().expenses.categories;
  // hasOwn: a category can have any name, "constructor" too.
  return (Object.hasOwn(labels, category) ? labels[category] : undefined) ?? category;
}

export const isFiltered = (f: ExpenseFilter) =>
  f.query.trim() !== '' || f.category !== '' || f.whose !== 'all';

/** Lower case without accents, so "cafe" finds "Café" and "lisboa" finds "Lisboa". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

function matchesWhose(e: FilterableExpense, whose: string) {
  if (whose === 'all') return true;
  if (whose.startsWith('paid:')) return e.paidBy.id === whose.slice(5);
  return true;
}

/**
 * Whether an expense passes the filter. The search looks at the description, the category and
 * who paid; every word must match somewhere ("taxi noa" finds Noa's taxi).
 */
export function matchesFilter(e: FilterableExpense, f: ExpenseFilter, viewerId: string) {
  if (f.category && e.category !== f.category) return false;
  if (!matchesWhose(e, f.whose)) return false;
  const words = fold(f.query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const payer = e.paidBy.id === viewerId ? `you ${e.paidBy.name}` : e.paidBy.name;
  const haystack = fold(`${e.description} ${categoryLabel(e.category)} ${payer}`);
  return words.every((w) => haystack.includes(w));
}

export function filterExpenses<E extends FilterableExpense>(
  expenses: readonly E[],
  f: ExpenseFilter,
  viewerId: string,
): E[] {
  return isFiltered(f) ? expenses.filter((e) => matchesFilter(e, f, viewerId)) : [...expenses];
}

export interface CategoryOption {
  value: string;
  label: string;
  count: number;
}

/**
 * The category pills: "All" first, then the categories the trip has, the usual ones in form order,
 * others alphabetically, "Other" after them as in the form, payments last. Counts follow the rest of the filter (who and search), so
 * a pill says what tapping it would show. The chosen category always stays, even at 0.
 */
export function categoryOptions(
  expenses: readonly FilterableExpense[],
  f: ExpenseFilter,
  viewerId: string,
): CategoryOption[] {
  const rest = { ...f, category: '' };
  const counts = new Map<string, number>();
  for (const e of expenses) counts.set(e.category, counts.get(e.category) ?? 0);
  for (const e of expenses)
    if (matchesFilter(e, rest, viewerId)) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  if (f.category && !counts.has(f.category)) counts.set(f.category, 0);
  const rank = (c: string) =>
    c === SETTLEMENT ? 3 : c === 'Other' ? 2 : USUAL.includes(c) ? 0 : 1;
  const ordered = [...counts.keys()].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 0 ? USUAL.indexOf(a) - USUAL.indexOf(b) : a.localeCompare(b)),
  );
  const all = [...counts.values()].reduce((a, b) => a + b, 0);
  return [
    { value: '', label: messagesFor().expenses.all, count: all },
    ...ordered.map((c) => ({ value: c, label: categoryLabel(c), count: counts.get(c) ?? 0 })),
  ];
}

/**
 * The "Whose expenses" choices: everyone's, then by who paid — you first, then everyone else who
 * paid something, by name.
 */
export function whoseOptions(
  expenses: readonly FilterableExpense[],
  viewerId: string,
): { value: string; label: string }[] {
  const t = messagesFor().expenses;
  const payers = new Map<string, string>();
  for (const e of expenses) if (e.paidBy.id !== viewerId) payers.set(e.paidBy.id, e.paidBy.name);
  return [
    { value: 'all', label: t.everyones },
    { value: `paid:${viewerId}`, label: t.paidByYou },
    ...[...payers]
      .sort(([, a], [, b]) => a.localeCompare(b))
      .map(([id, name]) => ({ value: `paid:${id}`, label: t.paidBy(name) })),
  ];
}

/**
 * What the filtered list adds up to, in the trip's currency: "4 of 23 · €312.40". Payments are
 * left out of the sum, as they are from Trip total. Summed in cents, never floats.
 */
export function filterSummary(
  shown: readonly FilterableExpense[],
  total: number,
  currency: string,
) {
  const cents = shown
    .filter((e) => !e.isSettlement)
    .reduce((sum, e) => sum + (parseCents(e.tripAmount) ?? 0), 0);
  return `${messagesFor().expenses.ofTotal(shown.length, total)} · ${formatMoney(Number(centsToDecimal(cents)), currency)}`;
}

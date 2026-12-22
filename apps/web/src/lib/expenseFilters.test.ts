import { describe, expect, it } from 'vitest';
import {
  categoryOptions,
  filterExpenses,
  filterSummary,
  isFiltered,
  NO_FILTER,
  whoseOptions,
  type FilterableExpense,
} from './expenseFilters';

const me = { id: 'u1', name: 'Ido' };
const noa = { id: 'u2', name: 'Noa' };
const maya = { id: 'u3', name: 'Maya' };

const e = (
  description: string,
  category: string,
  paidBy: { id: string; name: string },
  tripAmount: string,
  viewerShare = '0.00',
): FilterableExpense => ({
  description,
  category,
  paidBy,
  tripAmount,
  viewerShare,
  isSettlement: category === 'Settlement',
});

const list = [
  e('Dinner at Café Lisboa', 'Food', noa, '84.00', '28.00'),
  e('Taxi to the airport', 'Transport', noa, '30.00'),
  e('Groceries', 'Food', me, '42.10', '14.04'),
  e('Surf lesson', 'Kitesurfing', maya, '120.00'),
  e('Noa paid Ido', 'Settlement', noa, '50.00', '50.00'),
];

describe('expense filters', () => {
  it('shows everything without a filter', () => {
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(filterExpenses(list, NO_FILTER, me.id)).toHaveLength(5);
  });

  it('searches description, category and payer, ignoring case and accents', () => {
    const q = (query: string) =>
      filterExpenses(list, { ...NO_FILTER, query }, me.id).map((x) => x.description);
    expect(q('cafe')).toEqual(['Dinner at Café Lisboa']);
    expect(q('TRANSPORT')).toEqual(['Taxi to the airport']);
    expect(q('taxi noa')).toEqual(['Taxi to the airport']);
    expect(q('you')).toEqual(['Groceries']);
    expect(q('payments')).toEqual(['Noa paid Ido']);
    expect(q('  ')).toHaveLength(5);
    expect(q('museum')).toEqual([]);
  });

  it('filters by category and by whose', () => {
    expect(filterExpenses(list, { ...NO_FILTER, category: 'Food' }, me.id)).toHaveLength(2);
    expect(filterExpenses(list, { ...NO_FILTER, whose: `paid:${noa.id}` }, me.id)).toHaveLength(3);
    expect(
      filterExpenses(list, { query: 'dinner', category: 'Food', whose: `paid:${noa.id}` }, me.id),
    ).toHaveLength(1);
  });

  it('orders category pills and counts them under the rest of the filter', () => {
    const opts = categoryOptions(list, { ...NO_FILTER, whose: `paid:${noa.id}` }, me.id);
    expect(opts.map((o) => [o.label, o.count])).toEqual([
      ['All', 3],
      ['Food', 1],
      ['Transport', 1],
      ['Kitesurfing', 0],
      ['Payments', 1],
    ]);
    // "Other" comes after the trip's own, as in the form, and only payments after it
    expect(
      categoryOptions([...list, e('Tip', 'Other', me, '2.00')], NO_FILTER, me.id).map(
        (o) => o.label,
      ),
    ).toEqual(['All', 'Food', 'Transport', 'Kitesurfing', 'Other', 'Payments']);
    // the chosen category stays even when nothing has it
    expect(
      categoryOptions([], { ...NO_FILTER, category: 'Stay' }, me.id).map((o) => o.value),
    ).toEqual(['', 'Stay']);
  });

  it('lists you first among payers, then the others by name', () => {
    expect(whoseOptions(list, me.id).map((o) => o.label)).toEqual([
      'Everyone’s expenses',
      'Paid by you',
      'Paid by Maya',
      'Paid by Noa',
    ]);
  });

  it('no longer offers "the ones you’re in": that is the Mine tab', () => {
    expect(whoseOptions(list, me.id).map((o) => o.value)).not.toContain('mine');
  });

  it('sums what is shown in cents, leaving payments out', () => {
    expect(filterSummary(list, 9, 'EUR')).toBe('5 of 9 · €276.10');
    expect(filterSummary([], 9, 'EUR')).toBe('0 of 9 · €0.00');
  });
});

import { describe, expect, it } from 'vitest';
import { spendingStats } from '../src/lib/stats.js';

const spent = (category: string, cents: number, countsForBudget = true, day = '2027-03-02') => ({
  day,
  cents,
  category,
  countsForBudget,
});

describe('spendingStats', () => {
  it('breaks the spending down by category, biggest first, with each one’s percent of the whole', () => {
    const s = spendingStats({
      expenses: [
        spent('Food', 3_000),
        spent('Stay', 12_000),
        spent('Food', 1_500),
        spent('Activities', 3_500),
      ],
    });
    expect(s).toEqual({
      totalCents: 20_000,
      byCategory: [
        { category: 'Stay', cents: 12_000, percent: 60 },
        { category: 'Food', cents: 4_500, percent: 23 },
        { category: 'Activities', cents: 3_500, percent: 18 },
      ],
    });
  });

  it('gives every category its own bar, custom ones included, with no “Other” grouping', () => {
    const s = spendingStats({
      expenses: [spent('Food', 5_000), spent('Surf lessons', 100), spent('Other', 50)],
    });
    expect(s.byCategory.map((c) => c.category)).toEqual(['Food', 'Surf lessons', 'Other']);
  });

  it('counts expenses left out of the budget like any other spending', () => {
    const s = spendingStats({
      expenses: [spent('Transport', 64_000, false), spent('Food', 16_000)],
    });
    expect(s.totalCents).toBe(80_000);
    expect(s.byCategory).toEqual([
      { category: 'Transport', cents: 64_000, percent: 80 },
      { category: 'Food', cents: 16_000, percent: 20 },
    ]);
  });

  it('is empty with no spending', () => {
    expect(spendingStats({ expenses: [] })).toEqual({ totalCents: 0, byCategory: [] });
  });
});

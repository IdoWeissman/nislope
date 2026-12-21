import { describe, expect, it } from 'vitest';
import { spendingStats } from '../src/lib/stats.js';

const spent = (category: string, cents: number, countsForBudget = true, day = '2027-03-02') => ({
  day,
  cents,
  category,
  countsForBudget,
});

/** A 3-day trip, on its second day, with no budget. */
const trip = {
  startDate: '2027-03-01',
  endDate: '2027-03-03',
  today: '2027-03-02',
  budgetCents: null,
};
const days = (...d: [string, number, number][]) =>
  d.map(([day, countedCents, leftOutCents]) => ({ day, countedCents, leftOutCents }));

describe('spendingStats', () => {
  it('breaks the spending down by category, biggest first, with each one’s percent of the whole', () => {
    const s = spendingStats({
      ...trip,
      expenses: [
        spent('Food', 3_000),
        spent('Stay', 12_000),
        spent('Food', 1_500),
        spent('Activities', 3_500),
      ],
    });
    expect(s.totalCents).toBe(20_000);
    expect(s.byCategory).toEqual([
      { category: 'Stay', cents: 12_000, percent: 60 },
      { category: 'Food', cents: 4_500, percent: 23 },
      { category: 'Activities', cents: 3_500, percent: 17 },
    ]);
  });

  it('rounds the percents so they always add up to 100, giving the spare points to the biggest remainders', () => {
    // 45.2 + 24.5 + 16.4 + 13.9 = 100: plain rounding gives 45 + 25 + 16 + 14 = 100 here,
    // but 1/3 each gives 33 + 33 + 33 = 99, so the largest remainder takes the spare point.
    const thirds = spendingStats({
      ...trip,
      expenses: [spent('Food', 1_000), spent('Stay', 1_000), spent('Activities', 1_000)],
    });
    expect(thirds.byCategory.map((c) => c.percent)).toEqual([34, 33, 33]);
    // The demo's Group tab: 953.60 / 518.40 / 348.00 / 300.00 of 2,120.00 rounded to 45+24+16+14 = 99.
    const demo = spendingStats({
      ...trip,
      expenses: [
        spent('Transport', 95_360),
        spent('Stay', 51_840),
        spent('Food', 34_800),
        spent('Activities', 30_000),
      ],
    });
    expect(demo.byCategory.map((c) => c.percent)).toEqual([45, 25, 16, 14]);
  });

  it('says how much of the spending is left out of the budget', () => {
    const s = spendingStats({
      ...trip,
      expenses: [
        spent('Transport', 64_000, false),
        spent('Stay', 20_000, false, '2027-02-01'),
        spent('Food', 16_000),
      ],
    });
    expect(s.leftOutCents).toBe(84_000);
    expect(spendingStats({ ...trip, expenses: [spent('Food', 100)] }).leftOutCents).toBe(0);
  });

  it('gives every category its own bar, custom ones included, with no “Other” grouping', () => {
    const s = spendingStats({
      ...trip,
      expenses: [spent('Food', 5_000), spent('Surf lessons', 100), spent('Other', 50)],
    });
    expect(s.byCategory.map((c) => c.category)).toEqual(['Food', 'Surf lessons', 'Other']);
  });

  it('counts expenses left out of the budget like any other spending', () => {
    const s = spendingStats({
      ...trip,
      expenses: [spent('Transport', 64_000, false), spent('Food', 16_000)],
    });
    expect(s.totalCents).toBe(80_000);
    expect(s.byCategory).toEqual([
      { category: 'Transport', cents: 64_000, percent: 80 },
      { category: 'Food', cents: 16_000, percent: 20 },
    ]);
  });

  it('is empty with no spending, though every trip day still gets a bar', () => {
    expect(spendingStats({ ...trip, expenses: [] })).toEqual({
      totalCents: 0,
      leftOutCents: 0,
      byCategory: [],
      byDay: days(['2027-03-01', 0, 0], ['2027-03-02', 0, 0], ['2027-03-03', 0, 0]),
      before: null,
      after: null,
      budgetPerDayCents: null,
      averagePerDayCents: 0,
      notInAverage: { beforeTripCents: 0, laterDaysCents: 0, afterTripCents: 0 },
      today: '2027-03-02',
    });
  });
});

describe('spendingStats by day', () => {
  it('gives each trip day its spending, split into what counts against the budget and what’s left out', () => {
    const s = spendingStats({
      ...trip,
      expenses: [
        spent('Food', 2_000, true, '2027-03-01'),
        spent('Stay', 9_000, true, '2027-03-01'),
        spent('Transport', 64_000, false, '2027-03-01'),
        spent('Food', 1_500, true, '2027-03-03'),
        spent('Activities', 700, false, '2027-03-03'),
      ],
    });
    expect(s.byDay).toEqual(
      days(['2027-03-01', 11_000, 64_000], ['2027-03-02', 0, 0], ['2027-03-03', 1_500, 700]),
    );
  });

  it('puts spending dated before the first day or after the last into one Before / After bucket each', () => {
    const s = spendingStats({
      ...trip,
      expenses: [
        spent('Transport', 30_000, false, '2027-01-12'),
        spent('Stay', 20_000, true, '2027-02-27'),
        spent('Food', 1_000, true, '2027-03-02'),
        spent('Other', 450, true, '2027-03-09'),
      ],
    });
    expect(s.before).toEqual({ countedCents: 20_000, leftOutCents: 30_000 });
    expect(s.after).toEqual({ countedCents: 450, leftOutCents: 0 });
    expect(s.byDay).toEqual(
      days(['2027-03-01', 0, 0], ['2027-03-02', 1_000, 0], ['2027-03-03', 0, 0]),
    );
  });

  it('has no Before / After bucket when nothing was spent then', () => {
    const s = spendingStats({ ...trip, expenses: [spent('Food', 1_000, true, '2027-03-02')] });
    expect(s.before).toBeNull();
    expect(s.after).toBeNull();
  });

  it('draws the budget line at the budget shared over every trip day, rounded down', () => {
    const s = spendingStats({ ...trip, budgetCents: 100_000, expenses: [] });
    expect(s.budgetPerDayCents).toBe(33_333);
  });

  it('keeps the line whatever has been spent, unlike the budget card’s per-day share', () => {
    const s = spendingStats({
      ...trip,
      budgetCents: 90_000,
      expenses: [spent('Stay', 80_000, true, '2027-03-01')],
    });
    expect(s.budgetPerDayCents).toBe(30_000);
  });

  it('has no line without a budget', () => {
    expect(spendingStats({ ...trip, expenses: [] }).budgetPerDayCents).toBeNull();
  });
});

describe('spendingStats average per day', () => {
  it('averages the counted spending over the trip days so far, today included', () => {
    const s = spendingStats({
      ...trip,
      expenses: [
        spent('Stay', 9_000, true, '2027-03-01'),
        spent('Food', 1_001, true, '2027-03-02'),
      ],
    });
    expect(s.averagePerDayCents).toBe(5_001);
  });

  it('has no average before the trip starts', () => {
    const s = spendingStats({
      ...trip,
      today: '2027-02-27',
      expenses: [spent('Flights', 50_000, true, '2027-02-20')],
    });
    expect(s.averagePerDayCents).toBeNull();
  });

  it('covers every trip day once the trip is over', () => {
    const s = spendingStats({
      ...trip,
      today: '2027-04-10',
      expenses: [
        spent('Stay', 9_000, true, '2027-03-01'),
        spent('Food', 3_000, true, '2027-03-03'),
      ],
    });
    expect(s.averagePerDayCents).toBe(4_000);
  });

  it('counts today’s spending in the average', () => {
    const s = spendingStats({
      ...trip,
      today: '2027-03-01',
      expenses: [
        spent('Food', 2_500, true, '2027-03-01'),
        spent('Food', 7_000, true, '2027-03-02'),
      ],
    });
    expect(s.averagePerDayCents).toBe(2_500);
  });

  it('leaves expenses left out of the budget out of the average', () => {
    const s = spendingStats({
      ...trip,
      expenses: [
        spent('Food', 4_000, true, '2027-03-01'),
        spent('Flights', 60_000, false, '2027-03-02'),
      ],
    });
    expect(s.averagePerDayCents).toBe(2_000);
  });

  it('never counts Before / After the trip spending in the average', () => {
    const s = spendingStats({
      ...trip,
      today: '2027-03-05',
      expenses: [
        spent('Stay', 30_000, true, '2027-02-01'),
        spent('Food', 6_000, true, '2027-03-02'),
        spent('Taxi', 9_000, true, '2027-03-04'),
      ],
    });
    expect(s.averagePerDayCents).toBe(2_000);
  });
});

describe('spendingStats what the average leaves out', () => {
  it('names the counted spending before the trip, on later days and after the trip', () => {
    const s = spendingStats({
      ...trip,
      expenses: [
        spent('Flights', 20_000, true, '2027-02-20'),
        spent('Food', 4_000, true, '2027-03-02'),
        spent('Stay', 16_370, true, '2027-03-03'),
        spent('Taxi', 1_500, true, '2027-03-05'),
        spent('Flights', 9_900, false, '2027-02-21'),
        spent('Tour', 7_000, false, '2027-03-03'),
      ],
    });
    expect(s.notInAverage).toEqual({
      beforeTripCents: 20_000,
      laterDaysCents: 16_370,
      afterTripCents: 1_500,
    });
  });

  it('has no later days once the trip is over', () => {
    const s = spendingStats({
      ...trip,
      today: '2027-04-10',
      expenses: [spent('Stay', 16_370, true, '2027-03-03')],
    });
    expect(s.notInAverage).toEqual({ beforeTripCents: 0, laterDaysCents: 0, afterTripCents: 0 });
  });
});

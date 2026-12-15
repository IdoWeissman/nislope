import { describe, expect, it } from 'vitest';
import { budgetSpending, budgetStatus, tallyMyCosts } from '../src/lib/budget.js';

const trip = { startDate: '2027-03-01', endDate: '2027-03-10' };

describe('budgetStatus', () => {
  it('shares the whole budget over every day before the trip starts', () => {
    const s = budgetStatus({
      ...trip,
      budgetCents: 100_000,
      spending: [{ day: '2027-02-01', cents: 30_000 }], // flights, booked early
      today: '2027-02-20',
    });
    expect(s).toEqual({
      totalCents: 100_000,
      spentCents: 30_000,
      remainingCents: 70_000,
      daysLeft: 10,
      perDayCents: 7_000,
      leftTodayCents: null,
    });
  });

  it("takes today's spending off today's share, not off the other days", () => {
    const s = budgetStatus({
      ...trip,
      budgetCents: 100_000,
      spending: [
        { day: '2027-03-01', cents: 20_000 },
        { day: '2027-03-05', cents: 4_500 },
        { day: '2027-03-05', cents: 1_000 },
      ],
      today: '2027-03-05',
    });
    // 80,000 left this morning over 6 days (5th–10th) = 13,333 a day; 5,500 spent today.
    expect(s.daysLeft).toBe(6);
    expect(s.perDayCents).toBe(13_333);
    expect(s.leftTodayCents).toBe(7_833);
    expect(s.remainingCents).toBe(74_500);
  });

  it('goes negative for today when today alone goes over its share', () => {
    const s = budgetStatus({
      ...trip,
      budgetCents: 10_000,
      spending: [{ day: '2027-03-10', cents: 12_000 }],
      today: '2027-03-10',
    });
    expect(s.daysLeft).toBe(1);
    expect(s.perDayCents).toBe(10_000);
    expect(s.leftTodayCents).toBe(-2_000);
    expect(s.remainingCents).toBe(-2_000);
  });

  it('has no daily figure once nothing is left or the trip is over', () => {
    const over = budgetStatus({
      ...trip,
      budgetCents: 10_000,
      spending: [{ day: '2027-03-02', cents: 15_000 }],
      today: '2027-03-04',
    });
    expect(over).toMatchObject({ remainingCents: -5_000, perDayCents: null, leftTodayCents: null });

    const after = budgetStatus({ ...trip, budgetCents: 10_000, spending: [], today: '2027-03-11' });
    expect(after).toMatchObject({ daysLeft: 0, perDayCents: null, leftTodayCents: null });
  });
});

describe('tallyMyCosts', () => {
  const me = 'me';
  const other = 'other';

  it('adds personal expenses whole and only my share of shared ones', () => {
    const s = tallyMyCosts(
      [
        {
          day: '2027-03-01',
          tripCents: 1_200,
          personal: true,
          category: 'Food',
          excludeFromBudget: false,
          shares: [{ userId: me, cents: 1_200 }],
        },
        {
          day: '2027-03-02',
          tripCents: 9_000,
          personal: false,
          category: 'Food',
          excludeFromBudget: false,
          shares: [
            { userId: me, cents: 3_000 },
            { userId: other, cents: 6_000 },
          ],
        },
      ],
      me,
    );
    expect(s.personalCents).toBe(1_200);
    expect(s.groupShareCents).toBe(3_000);
    expect(s.expenses).toEqual([
      { day: '2027-03-01', cents: 1_200, category: 'Food', countsForBudget: true },
      { day: '2027-03-02', cents: 3_000, category: 'Food', countsForBudget: true },
    ]);
  });

  it('converts my share into the trip currency when the expense was paid in another', () => {
    // 100.00 USD split 50/50, worth €92.00: my share is €46.00.
    const s = tallyMyCosts(
      [
        {
          day: '2027-03-02',
          tripCents: 9_200,
          personal: false,
          category: 'Food',
          excludeFromBudget: false,
          shares: [
            { userId: me, cents: 5_000 },
            { userId: other, cents: 5_000 },
          ],
        },
      ],
      me,
    );
    expect(s.groupShareCents).toBe(4_600);
    expect(s.expenses).toEqual([
      { day: '2027-03-02', cents: 4_600, category: 'Food', countsForBudget: true },
    ]);
  });

  it('keeps expenses left out of the budget in the totals but not in the budget spending', () => {
    const s = tallyMyCosts(
      [
        {
          day: '2027-02-01',
          tripCents: 64_000,
          personal: false,
          category: 'Food',
          excludeFromBudget: true,
          shares: [
            { userId: me, cents: 32_000 },
            { userId: other, cents: 32_000 },
          ],
        },
      ],
      me,
    );
    expect(s.groupShareCents).toBe(32_000);
    expect(s.expenses).toHaveLength(1);
    expect(budgetSpending(s.expenses)).toEqual([]);
  });

  it("skips expenses I'm not in", () => {
    const s = tallyMyCosts(
      [
        {
          day: '2027-03-02',
          tripCents: 5_000,
          personal: false,
          category: 'Food',
          excludeFromBudget: false,
          shares: [{ userId: other, cents: 5_000 }],
        },
      ],
      me,
    );
    expect(s).toEqual({ personalCents: 0, groupShareCents: 0, expenses: [] });
  });
  it('lists what each expense costs me, by category, for the Mine tab stats', () => {
    const s = tallyMyCosts(
      [
        {
          day: '2027-03-01',
          tripCents: 1_200,
          personal: true,
          category: 'Souvenirs',
          excludeFromBudget: false,
          shares: [{ userId: me, cents: 1_200 }],
        },
        {
          day: '2027-02-01',
          tripCents: 64_000,
          personal: false,
          category: 'Transport',
          excludeFromBudget: true,
          shares: [
            { userId: me, cents: 32_000 },
            { userId: other, cents: 32_000 },
          ],
        },
        {
          day: '2027-03-02',
          tripCents: 3_000,
          personal: false,
          category: 'Food',
          excludeFromBudget: false,
          shares: [
            { userId: me, cents: 0 },
            { userId: other, cents: 3_000 },
          ],
        },
      ],
      me,
    );
    expect(s.expenses).toEqual([
      { day: '2027-03-01', cents: 1_200, category: 'Souvenirs', countsForBudget: true },
      { day: '2027-02-01', cents: 32_000, category: 'Transport', countsForBudget: false },
    ]);
  });
});

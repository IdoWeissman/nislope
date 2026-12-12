import { describe, expect, it } from 'vitest';
import { budgetStatus } from '../src/lib/budget.js';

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

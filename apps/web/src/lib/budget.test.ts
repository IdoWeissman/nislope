import { describe, expect, it } from 'vitest';
import { budgetLine } from './budget';

describe('budgetLine', () => {
  it("gives today's share while the trip is on, signed when it's spent", () => {
    expect(
      budgetLine({ remaining: '900.00', perDay: '300.00', leftToday: '27.80' }, 'EUR'),
    ).toEqual({ label: 'Left today', value: '€27.80' });
    expect(
      budgetLine({ remaining: '900.00', perDay: '300.00', leftToday: '-20.00' }, 'EUR')?.value,
    ).toBe('−€20.00');
  });

  it('gives the daily share before the trip, and how far over once it is spent', () => {
    expect(budgetLine({ remaining: '1500.00', perDay: '250.00', leftToday: null }, 'EUR')).toEqual({
      label: 'Budget',
      value: '€250.00 a day',
    });
    expect(budgetLine({ remaining: '-120.00', perDay: null, leftToday: null }, 'EUR')).toEqual({
      label: 'Over budget',
      value: '€120.00',
    });
  });

  it('says nothing without a budget or once the trip is over and some is left', () => {
    expect(budgetLine(null, 'EUR')).toBeNull();
    expect(budgetLine({ remaining: '40.00', perDay: null, leftToday: null }, 'EUR')).toBeNull();
  });
});

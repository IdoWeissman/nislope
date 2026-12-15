import { describe, expect, it } from 'vitest';
import { budgetLine, myBudgetLine } from './budget';

describe('budgetLine', () => {
  it("gives today's share while the trip is on, signed when it's spent", () => {
    expect(
      budgetLine({ remaining: '900.00', perDay: '300.00', leftToday: '27.80' }, 'EUR'),
    ).toEqual({ kind: 'today', label: 'Left today', value: '€27.80' });
    expect(
      budgetLine({ remaining: '900.00', perDay: '300.00', leftToday: '-20.00' }, 'EUR')?.value,
    ).toBe('−€20.00');
  });

  it('gives the daily share before the trip, and how far over once it is spent', () => {
    expect(budgetLine({ remaining: '1500.00', perDay: '250.00', leftToday: null }, 'EUR')).toEqual({
      kind: 'daily',
      label: 'Budget',
      value: '€250.00 a day',
    });
    expect(budgetLine({ remaining: '-120.00', perDay: null, leftToday: null }, 'EUR')).toEqual({
      kind: 'over',
      label: 'Over budget',
      value: '€120.00',
    });
  });

  it('says nothing without a budget or once the trip is over and some is left', () => {
    expect(budgetLine(null, 'EUR')).toBeNull();
    expect(budgetLine({ remaining: '40.00', perDay: null, leftToday: null }, 'EUR')).toBeNull();
  });
});

describe('myBudgetLine', () => {
  it("names the viewer's own budget and says what the figure is", () => {
    expect(
      myBudgetLine({ remaining: '400.00', perDay: '130.00', leftToday: '16.20' }, 'EUR'),
    ).toEqual({ kind: 'today', label: 'Your budget', value: '€16.20 left today' });
    expect(
      myBudgetLine({ remaining: '400.00', perDay: '130.00', leftToday: '-4.00' }, 'EUR')?.value,
    ).toBe('−€4.00 left today');
    expect(myBudgetLine({ remaining: '800.00', perDay: '100.00', leftToday: null }, 'EUR')).toEqual(
      { kind: 'daily', label: 'Your budget', value: '€100.00 a day' },
    );
    expect(myBudgetLine({ remaining: '-30.00', perDay: null, leftToday: null }, 'EUR')).toEqual({
      kind: 'over',
      label: 'Your budget',
      value: '€30.00 over',
    });
  });

  it('says nothing without a personal budget', () => {
    expect(myBudgetLine(null, 'EUR')).toBeNull();
  });
});

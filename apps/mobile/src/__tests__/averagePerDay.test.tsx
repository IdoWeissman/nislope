import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { SpendingStats, type StatsFigures } from '../components/expenses/SpendingStats';

const stats: StatsFigures = {
  total: '1060.00',
  byCategory: [{ category: 'Food', amount: '1060.00', percent: 100 }],
  byDay: [
    { day: '2027-03-01', counted: '300.00', leftOut: '640.00' },
    { day: '2027-03-02', counted: '120.00', leftOut: '0.00' },
    { day: '2027-03-03', counted: '0.00', leftOut: '0.00' },
  ],
  before: null,
  after: null,
  budgetPerDay: null,
  averagePerDay: '210.00',
  leftOut: '0.00',
  today: '2027-03-02',
};

const show = (over: Partial<StatsFigures> = {}) =>
  render(
    <SpendingStats
      stats={{ ...stats, ...over }}
      currency="EUR"
      category=""
      onCategory={jest.fn()}
      startOpen
    />,
  );
const average = () => screen.queryByTestId('stats-average')?.props.accessibilityLabel;

describe('Spending stats · average per day (app)', () => {
  it('shows the average on its own without a budget', async () => {
    await show();
    expect(average()).toBe(
      'Average per day: €210.00. Spending in the budget, over the trip days so far',
    );
    expect(screen.getByText('€210.00')).toBeTruthy();
    expect(screen.getByText('Spending in the budget, over the trip days so far')).toBeTruthy();
  });

  it('sets it beside the even split, never a verdict that could argue with Left today', async () => {
    await show({ budgetPerDay: '416.66' });
    expect(average()).toBe(
      'Average per day: €210.00. Spending in the budget, over the trip days so far. Even split of the budget: €416.66 a day',
    );
  });

  it('calls the even split your budget’s on Mine', async () => {
    await render(
      <SpendingStats
        stats={{ ...stats, budgetPerDay: '133.33' }}
        currency="EUR"
        category=""
        onCategory={jest.fn()}
        mine
        startOpen
      />,
    );
    expect(average()).toMatch(/Even split of your budget: €133\.33 a day$/);
  });

  it('shows nothing before the trip starts', async () => {
    await show({ averagePerDay: null, budgetPerDay: '416.66' });
    expect(average()).toBeUndefined();
  });
});

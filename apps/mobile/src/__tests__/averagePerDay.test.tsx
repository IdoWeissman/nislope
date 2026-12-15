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
  averageVsBudget: null,
  today: '2027-03-02',
};

const show = (over: Partial<StatsFigures> = {}) =>
  render(
    <SpendingStats
      stats={{ ...stats, ...over }}
      currency="EUR"
      home={null}
      category=""
      onCategory={jest.fn()}
      startOpen
    />,
  );
const average = () => screen.queryByTestId('stats-average')?.props.accessibilityLabel;

describe('Spending stats · average per day (app)', () => {
  it('shows the average on its own without a budget', async () => {
    await show();
    expect(average()).toBe('Average per day: €210.00');
    expect(screen.getByText('€210.00')).toBeTruthy();
  });

  it('compares it with the budget line, under or over', async () => {
    const { unmount } = await show({ budgetPerDay: '416.66', averageVsBudget: '-206.66' });
    expect(screen.getByText('€206.66 under the budget’s €416.66 a day')).toBeTruthy();
    expect(average()).toBe('Average per day: €210.00, €206.66 under the budget’s €416.66 a day');
    unmount();
    await show({ budgetPerDay: '133.33', averageVsBudget: '76.67' });
    expect(screen.getByText('€76.67 over the budget’s €133.33 a day')).toBeTruthy();
  });

  it('shows nothing before the trip starts', async () => {
    await show({ averagePerDay: null, budgetPerDay: '416.66' });
    expect(average()).toBeUndefined();
  });
});

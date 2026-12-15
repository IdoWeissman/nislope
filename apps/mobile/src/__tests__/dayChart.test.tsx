import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { SpendingStats, type StatsFigures } from '../components/expenses/SpendingStats';

const day = (d: string, counted: string, leftOut: string) => ({ day: d, counted, leftOut });
const stats: StatsFigures = {
  total: '1060.00',
  byCategory: [{ category: 'Food', amount: '1060.00', percent: 100 }],
  byDay: [
    day('2027-03-01', '300.00', '640.00'),
    day('2027-03-02', '120.00', '0.00'),
    day('2027-03-03', '0.00', '0.00'),
  ],
  before: null,
  after: null,
  budgetPerDay: null,
  averagePerDay: null,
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
const bars = () => screen.getAllByTestId(/^stats-day-/).map((b) => b.props.accessibilityLabel);

describe('Spending stats · by day (app)', () => {
  it('has a bar per trip day that reads its spending, left-out part included, today marked', async () => {
    await show();
    expect(screen.getByText('BY DAY')).toBeTruthy();
    expect(bars()).toEqual([
      'Mon, Mar 1: €940.00, of which €640.00 left out of the budget',
      'Tue, Mar 2, today: €120.00',
      'Wed, Mar 3: nothing spent',
    ]);
  });

  it('adds Before the trip and After the trip bars only when there was spending then', async () => {
    await show({
      before: { counted: '200.00', leftOut: '0.00' },
      after: { counted: '0.00', leftOut: '15.00' },
    });
    const all = bars();
    expect(all).toHaveLength(5);
    expect(all[0]).toBe('Before the trip: €200.00');
    expect(all[4]).toBe('After the trip: €15.00, of which €15.00 left out of the budget');
  });

  it('draws the budget line and says which days went over it; none without a budget', async () => {
    const { unmount } = await show({ budgetPerDay: '250.00' });
    expect(screen.getByText('Budget line: €250.00 a day')).toBeTruthy();
    expect(bars()[0]).toBe(
      'Mon, Mar 1: €940.00, of which €640.00 left out of the budget, over the line',
    );
    await unmount();
    await show();
    expect(screen.queryByText(/Budget line/)).toBeNull();
  });
});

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

  it('draws the budget line and says which days went over it and which stayed under; none without a budget', async () => {
    const { unmount } = await show({ budgetPerDay: '250.00' });
    expect(screen.getByText('Budget line: €250.00 a day')).toBeTruthy();
    expect(bars()[0]).toBe(
      'Mon, Mar 1: €940.00, of which €640.00 left out of the budget, over the line',
    );
    expect(bars()[1]).toBe('Tue, Mar 2, today: €120.00, under the line');
    await unmount();
    await show();
    expect(screen.queryByText(/Budget line/)).toBeNull();
  });

  it('caps a Before the trip bar taller than the trip days and writes its amount under it', async () => {
    await show({ before: { counted: '2000.00', leftOut: '0.00' } });
    expect(bars()[0]).toBe('Before the trip: €2,000.00');
    expect(screen.getByText('€2,000.00')).toBeTruthy();
    // Both the capped bar and the tallest trip day fill the 128px plot.
    const heights = screen
      .getAllByTestId('stats-bar')
      .map((b) => [b.props.style].flat().find((st) => st && 'height' in st)?.height);
    expect(heights[0]).toBe(128);
    expect(heights[1]).toBe(128);
  });

  it('labels the days at the small text size', async () => {
    await show();
    const label = screen.getByText('1');
    expect(
      [label.props.style].flat(3).find((st) => st && 'fontSize' in st && st.fontSize === 12),
    ).toBeTruthy();
  });
});

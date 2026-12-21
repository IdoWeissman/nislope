import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SpendingStats, type StatsFigures } from '../components/expenses/SpendingStats';
import { colors } from '../theme/tokens';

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
  notInAverage: { beforeTrip: '0.00', laterDays: '0.00', afterTrip: '0.00' },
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
const bars = () => screen.getAllByTestId(/^stats-day-/).map((b) => b.props.accessibilityLabel);

describe('Spending stats · by day (app)', () => {
  it('has a bar per trip day that reads its spending, left-out part included, today marked', async () => {
    await show();
    expect(screen.getByText('BY DAY')).toBeTruthy();
    expect(bars()).toEqual([
      'Mon, Mar 1: €940.00, of which €640.00 left out of the budget',
      'Today, Tue, Mar 2: €120.00',
      'Wed, Mar 3, still to come: nothing spent',
    ]);
  });

  it('repeats the Budget card’s Left today for today, so the chart can’t argue with it', async () => {
    await render(
      <SpendingStats
        stats={{ ...stats, budgetPerDay: '250.00', averagePerDay: '210.00' }}
        currency="EUR"
        category=""
        onCategory={jest.fn()}
        leftToday="-22.20"
        startOpen
      />,
    );
    expect(screen.getByTestId('day-readout').props.children).toBe(
      'Today, Tue, Mar 2: €120.00 · Left\u00a0today\u00a0−\u2060€22.20',
    );
    // Left today leads the collapsed line, in red when it's below zero.
    const verdict = screen.getByText('Left\u00a0today\u00a0−\u2060€22.20');
    expect(StyleSheet.flatten(verdict.props.style).color).toBe(colors.negativeInk);
    expect(screen.getByTestId('spending-stats').props.accessibilityLabel).toBe(
      'Spending stats. Left\u00a0today\u00a0−\u2060€22.20 · €210.00 a day so far',
    );
    await fireEvent.press(screen.getByTestId('stats-day-2027-03-01'));
    expect(screen.getByTestId('day-readout').props.children).not.toMatch(/Left today/);
  });

  it('marks today’s share of what’s left on today’s bar, and keys it', async () => {
    await render(
      <SpendingStats
        stats={{ ...stats, budgetPerDay: '250.00' }}
        currency="EUR"
        category=""
        onCategory={jest.fn()}
        todayShare="347.40"
        startOpen
      />,
    );
    expect(screen.getByTestId('today-share')).toBeTruthy();
    expect(screen.getByText('Today’s share of what’s left: €347.40')).toBeTruthy();
  });

  it('offers a way back to today once another day is tapped', async () => {
    await show();
    expect(screen.queryByTestId('stats-back-to-today')).toBeNull();
    await fireEvent.press(screen.getByTestId('stats-day-2027-03-01'));
    await fireEvent.press(screen.getByTestId('stats-back-to-today'));
    expect(screen.getByTestId('day-readout').props.children).toBe('Today, Tue, Mar 2: €120.00');
    expect(screen.queryByTestId('stats-back-to-today')).toBeNull();
  });

  it('keys spending booked for later days, Today first', async () => {
    await show({ byDay: [stats.byDay[0]!, stats.byDay[1]!, day('2027-03-03', '80.00', '0.00')] });
    expect(screen.getByText('Booked for later days')).toBeTruthy();
  });

  it('shows a day’s amount above the chart, today first, and another day’s when it is tapped', async () => {
    await show({ budgetPerDay: '250.00' });
    const readout = () => screen.getByTestId('day-readout').props.children;
    expect(readout()).toBe('Today, Tue, Mar 2: €120.00');
    const monday = screen.getByTestId('stats-day-2027-03-01');
    expect(monday.props.accessibilityRole).toBe('radio');
    await fireEvent.press(monday);
    expect(screen.getByTestId('stats-day-2027-03-01').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(readout()).toBe('Mon, Mar 1: €940.00, of which €640.00 left out of the budget');
  });

  it('calls the line your budget per day on Mine', async () => {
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
    expect(screen.getByText('Your budget per day, whole trip: €133.33')).toBeTruthy();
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

  it('keys the Today mark only when a bar is today', async () => {
    const { unmount } = await show();
    expect(screen.getByText('Today')).toBeTruthy();
    await unmount();
    await show({ today: '2027-04-01' });
    expect(screen.queryByText('Today')).toBeNull();
  });

  it('draws the budget per day as a line with no verdict on a day; none without a budget', async () => {
    const { unmount } = await show({ budgetPerDay: '250.00' });
    expect(screen.getByText('Budget per day, whole trip: €250.00')).toBeTruthy();
    expect(bars()[0]).toBe('Mon, Mar 1: €940.00, of which €640.00 left out of the budget');
    expect(bars()[1]).toBe('Today, Tue, Mar 2: €120.00');
    await unmount();
    await show();
    expect(screen.queryByText(/budget per day/i)).toBeNull();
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

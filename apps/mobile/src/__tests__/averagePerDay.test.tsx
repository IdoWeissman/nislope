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

  it('sets it beside the budget per day, never a verdict that could argue with Left today', async () => {
    await show({ budgetPerDay: '416.66' });
    expect(average()).toBe(
      'Average per day: €210.00. Spending in the budget, over the trip days so far. Budget per day, whole trip: €416.66',
    );
  });

  it('says what budget spending it leaves out, so it squares with Left today', async () => {
    await show({
      budgetPerDay: '416.66',
      notInAverage: { beforeTrip: '200.00', laterDays: '163.70', afterTrip: '0.00' },
    });
    const note =
      'Spending in the budget, over the trip days so far, not counting €200.00 before the trip or €163.70 booked for later days';
    expect(screen.getByText(note)).toBeTruthy();
    expect(average()).toBe(
      `Average per day: €210.00. ${note}. Budget per day, whole trip: €416.66`,
    );
  });

  it('calls it your budget per day on Mine', async () => {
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
    expect(average()).toMatch(/Your budget per day, whole trip: €133\.33$/);
  });

  it('shows nothing before the trip starts', async () => {
    await show({ averagePerDay: null, budgetPerDay: '416.66' });
    expect(average()).toBeUndefined();
  });
});

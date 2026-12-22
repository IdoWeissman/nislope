import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, within } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import * as ExpoRouter from 'expo-router';
import { router } from 'expo-router';
import ExpensesScreen, { TripExpensesDocument } from '../../app/(app)/trips/[id]/expenses/index';
import type { TripExpensesQuery } from '../gql/graphql';
import { failing, renderScreen, trip } from './render';

/** Stats with no day chart (the day chart has its own tests). */
const NO_DAYS = {
  byDay: [],
  before: null,
  after: null,
  budgetPerDay: null,
  averagePerDay: null,
  notInAverage: {
    __typename: 'NotInAverage' as const,
    beforeTrip: '0.00',
    laterDays: '0.00',
    afterTrip: '0.00',
  },
  leftOut: '0.00',
  today: '2027-03-02',
};

type Expenses = NonNullable<TripExpensesQuery['trip']>;

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void store.set(k, v),
  };
});

const NO_STATS = {
  __typename: 'SpendingStats' as const,
  ...NO_DAYS,
  total: '0.00',
  byCategory: [],
};

const expenses = (overrides: Partial<Expenses> = {}, homeCurrency: string | null = null) => ({
  request: { query: TripExpensesDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      me: { __typename: 'User', id: 'user-1', homeCurrency },
      trip: {
        __typename: 'Trip',
        id: trip.id,
        currency: 'EUR',
        budget: null,
        categories: [],
        homeRate: null,
        expenseSummary: {
          __typename: 'ExpenseSummary',
          stats: NO_STATS,
          total: '0.00',
          viewerPaid: '0.00',
          viewerBalance: '0.00',
          expenseCount: 0,
          budget: null,
        },
        expenses: [],
        myExpenses: [],
        mySpending: {
          __typename: 'MySpending',
          stats: NO_STATS,
          personal: '0.00',
          groupShare: '0.00',
          total: '0.00',
          budget: null,
        },
        balances: [],
        settlements: [],
        ...overrides,
      },
    } satisfies TripExpensesQuery,
  },
});

const dinner: Expenses['expenses'][number] = {
  __typename: 'Expense',
  id: 'expense-1',
  description: 'Dinner at Taberna',
  category: 'FOOD',
  amount: '84.50',
  currency: 'EUR',
  exchangeRate: '1',
  tripAmount: '84.50',
  homeAmount: null,
  splitMethod: 'EQUAL',
  spentAt: '2030-05-02T20:00:00.000Z',
  viewerShare: '84.50',
  isSettlement: false,
  personal: false,
  excludeFromBudget: false,
  paidBy: { __typename: 'User', id: 'user-1', name: 'Maya Cohen' },
  splits: [
    {
      __typename: 'ExpenseSplit',
      amount: '84.50',
      percent: null,
      user: { __typename: 'User', id: 'user-1' },
    },
  ],
};

describe('Expenses · Group | Mine', () => {
  const nata: Expenses['expenses'][number] = {
    ...dinner,
    id: 'expense-9',
    description: 'Pastéis de nata',
    amount: '7.40',
    tripAmount: '7.40',
    viewerShare: '7.40',
    splitMethod: 'EXACT',
    personal: true,
  };
  const shared = { ...dinner, viewerShare: '21.13', paidBy: { ...dinner.paidBy, id: 'user-2' } };

  test('a link with ?tab=mine opens Mine, also when Expenses is already open', async () => {
    let params: Record<string, string> = { id: trip.id };
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockImplementation(() => params);
    const mocks = [expenses({ expenses: [shared], myExpenses: [nata, shared] })];
    const view = await renderScreen(<ExpensesScreen />, { inTrip: true, mocks });
    expect(await screen.findByText('Your balance')).toBeTruthy();
    params = { id: trip.id, tab: 'mine' };
    await view.rerender(<ExpensesScreen />);
    expect(await screen.findByText('My expenses')).toBeTruthy();
    linkParams.mockImplementation(() => ({ id: trip.id }));
  });

  test('a link with a category opens the list on it, once', async () => {
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockImplementation(() => ({ id: trip.id, tab: 'mine', category: 'Food' }));
    try {
      const food = { ...nata, category: 'Food' };
      await renderScreen(<ExpensesScreen />, {
        inTrip: true,
        mocks: [expenses({ expenses: [shared], myExpenses: [food, shared] })],
      });
      expect(await screen.findByText('Pastéis de nata')).toBeTruthy();
      expect(screen.queryByText('Dinner at Taberna')).toBeNull();
      expect(router.setParams).toHaveBeenCalledWith({ category: undefined });
    } finally {
      linkParams.mockImplementation(() => ({ id: trip.id }));
    }
  });

  test('Mine lists my personal expenses and my share of shared ones, full amount under it', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [expenses({ expenses: [shared], myExpenses: [nata, shared] })],
    });
    await fireEvent.press(await screen.findByRole('tab', { name: 'Mine' }));
    expect(await screen.findByText('My expenses')).toBeTruthy();
    expect(screen.getByText('Pastéis de nata')).toBeTruthy();
    expect(screen.getByText(/^Personal ·/)).toBeTruthy();
    expect(screen.getByText('€21.13')).toBeTruthy();
    expect(screen.getByText('of €84.50')).toBeTruthy();
    expect(screen.queryByText('Your balance')).toBeNull();
    expect(screen.queryByLabelText(/^Whose expenses/)).toBeNull();
  });

  test('Mine shows my share of a shared expense in my home currency too', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [
        expenses(
          {
            homeRate: { __typename: 'HomeRate', currency: 'ILS', rate: '4', date: '2030-05-02' },
            expenses: [{ ...shared, homeAmount: '338.00' }],
            myExpenses: [{ ...shared, homeAmount: '338.00' }],
          },
          'ILS',
        ),
      ],
    });
    await fireEvent.press(await screen.findByRole('tab', { name: 'Mine' }));
    expect(await screen.findByText('of €84.50')).toBeTruthy();
    expect(screen.getByText('≈ ₪84.52')).toBeTruthy();
  });

  test('Mine empty: invites a first personal expense, and + Expense opens the form on Personal', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses()] });
    await fireEvent.press(await screen.findByRole('tab', { name: 'Mine' }));
    expect(await screen.findByText(/Nothing of yours yet/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Add personal expense'));
    expect(router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({ params: { id: trip.id, personal: '1' } }),
    );
  });

  test('Mine adds up what the trip costs me, and offers my own budget', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [
        expenses({
          myExpenses: [nata],
          mySpending: {
            __typename: 'MySpending',
            stats: NO_STATS,
            personal: '7.40',
            groupShare: '21.13',
            total: '28.53',
            budget: null,
          },
        }),
      ],
    });
    await fireEvent.press(await screen.findByRole('tab', { name: 'Mine' }));
    expect(await screen.findByText('My trip')).toBeTruthy();
    expect(screen.getByText('€28.53')).toBeTruthy();
    expect(screen.getByText('My share of group')).toBeTruthy();
    await fireEvent.press(screen.getByText('Set my budget'));
    expect(router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/trips/[id]/expenses/my-budget' }),
    );
  });

  test('Mine shows my budget card with what is left today', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [
        expenses({
          mySpending: {
            __typename: 'MySpending',
            stats: NO_STATS,
            personal: '7.40',
            groupShare: '21.13',
            total: '28.53',
            budget: {
              __typename: 'BudgetStatus',
              total: '800.00',
              spent: '28.53',
              remaining: '771.47',
              daysLeft: 4,
              perDay: '192.86',
              leftToday: '185.46',
            },
          },
        }),
      ],
    });
    await fireEvent.press(await screen.findByRole('tab', { name: 'Mine' }));
    expect(await screen.findByText('My budget')).toBeTruthy();
    expect(screen.getByText('€771.47 left')).toBeTruthy();
    expect(screen.getByText('€185.46')).toBeTruthy();
    expect(screen.getByLabelText('Change my budget')).toBeTruthy();
  });

  test('Group never shows a personal expense of mine in its list', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [expenses({ expenses: [shared], myExpenses: [nata, shared] })],
    });
    expect(await screen.findByText('Dinner at Taberna')).toBeTruthy();
    expect(screen.queryByText('Pastéis de nata')).toBeNull();
  });
});

describe('Expenses', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses()] });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(4);
    // A 56px row holds Spending stats' place.
    expect(
      screen.getByTestId('spending-stats-loading', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty: invites the first expense', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses()] });
    expect(await screen.findByText(/No expenses yet/)).toBeTruthy();
    expect(screen.getByText('Add the first expense')).toBeTruthy();
  });

  test('loaded: lists the expense', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [
        expenses({
          expenses: [dinner],
          expenseSummary: {
            __typename: 'ExpenseSummary',
            stats: NO_STATS,
            total: '84.50',
            viewerPaid: '84.50',
            viewerBalance: '0.00',
            expenseCount: 1,
            budget: null,
          },
        }),
      ],
    });
    expect(await screen.findByText('Dinner at Taberna')).toBeTruthy();
    expect(screen.getByText('1 total')).toBeTruthy();
  });

  test('an expense left out of the budget is marked "Not in budget"', async () => {
    const flight = { ...dinner, id: 'expense-2', description: 'Flights', excludeFromBudget: true };
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [expenses({ expenses: [dinner, flight] })],
    });
    expect(await screen.findByText('Flights')).toBeTruthy();
    expect(screen.getAllByText('Not in budget')).toHaveLength(1);
  });

  test('large text: the amount goes under the title, so a long title never breaks mid-word', async () => {
    const dims = jest
      .spyOn(ReactNative.Dimensions, 'get')
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1.6 });
    try {
      await renderScreen(<ExpensesScreen />, {
        inTrip: true,
        mocks: [expenses({ expenses: [dinner] })],
      });
      const title = await screen.findByText('Dinner at Taberna');
      // The title's column (the View around it) also holds the amount.
      let column = title.parent;
      while (column && column.type !== 'View') column = column.parent;
      expect(within(column!).getByText('€84.50')).toBeTruthy();
    } finally {
      dims.mockRestore();
    }
  });

  test('loaded: an expense in another currency shows its own amount and what it counts as', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [
        expenses({
          expenses: [
            {
              ...dinner,
              id: 'expense-2',
              description: 'Boat in Sintra',
              amount: '100.00',
              currency: 'USD',
              tripAmount: '92.00',
              viewerShare: '50.00',
            },
          ],
        }),
      ],
    });
    expect(await screen.findByText('Boat in Sintra')).toBeTruthy();
    expect(screen.getByText('$100.00')).toBeTruthy();
    expect(screen.getByText('≈ €92.00')).toBeTruthy();
    expect(screen.getByText(/your share \$50\.00/)).toBeTruthy();
    expect(screen.getByText(/Totals in EUR/)).toBeTruthy();
  });

  test('a tap on an expense opens it to edit', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [expenses({ expenses: [dinner] })],
    });
    fireEvent.press(await screen.findByLabelText(/^Edit Dinner at Taberna, €84\.50\. .* · FOOD/));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/trips/[id]/expenses/[expenseId]',
      params: { id: trip.id, expenseId: 'expense-1' },
    });
  });

  test('filters: search, category pills and clear', async () => {
    const taxi = {
      ...dinner,
      id: 'expense-3',
      description: 'Taxi to Belém',
      category: 'Transport',
      amount: '18.00',
      tripAmount: '18.00',
    };
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [expenses({ expenses: [{ ...dinner, category: 'Food' }, taxi] })],
    });
    await fireEvent.changeText(await screen.findByLabelText('Search expenses'), 'belem');
    expect(screen.queryByText('Dinner at Taberna')).toBeNull();
    expect(screen.getByText('Taxi to Belém')).toBeTruthy();
    expect(screen.getByText('1 of 2 · €18.00')).toBeTruthy();

    await fireEvent.press(screen.getByText('Clear filters'));
    await fireEvent.press(screen.getByLabelText('Food, 1 expense'));
    expect(screen.getByText('Dinner at Taberna')).toBeTruthy();
    expect(screen.queryByText('Taxi to Belém')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Search expenses'), 'museum');
    expect(screen.getByText(/No expenses match/)).toBeTruthy();
    await fireEvent.press(screen.getAllByText('Clear filters')[0]!);
    expect(screen.getByText('Dinner at Taberna')).toBeTruthy();
    expect(screen.getByText('Taxi to Belém')).toBeTruthy();
  });

  test('budget: offers editors a budget when there is none', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses()] });
    expect(await screen.findByText('Set a budget')).toBeTruthy();
  });

  test('budget: what is left, the bar and today’s share', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [
        expenses({
          budget: '2500.00',
          expenseSummary: {
            __typename: 'ExpenseSummary',
            stats: NO_STATS,
            total: '1000.00',
            viewerPaid: '0.00',
            viewerBalance: '0.00',
            expenseCount: 0,
            budget: {
              __typename: 'BudgetStatus',
              total: '2500.00',
              spent: '1000.00',
              remaining: '1500.00',
              daysLeft: 3,
              perDay: '500.00',
              leftToday: '-20.00',
            },
          },
        }),
      ],
    });
    expect(await screen.findByText('€1,500.00 left')).toBeTruthy();
    expect(screen.getByText('€1,000.00 spent of €2,500.00')).toBeTruthy();
    expect(screen.getByText('€500.00 a day for the 3 days left')).toBeTruthy();
    expect(screen.getByText('−€20.00')).toBeTruthy();
    expect(screen.getByLabelText('Change the budget')).toBeTruthy();
  });

  test('home currency: amounts also in it, and a way to change it', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [
        expenses(
          {
            homeRate: { __typename: 'HomeRate', currency: 'ILS', rate: '4', date: '2030-05-02' },
            expenses: [{ ...dinner, homeAmount: '338.00' }],
            settlements: [
              {
                __typename: 'Settlement',
                amount: '10.00',
                from: { __typename: 'User', id: 'user-2', name: 'Noa' },
                to: { __typename: 'User', id: 'user-1', name: 'Maya Cohen' },
              },
            ],
            expenseSummary: {
              __typename: 'ExpenseSummary',
              stats: NO_STATS,
              total: '84.50',
              viewerPaid: '84.50',
              viewerBalance: '10.00',
              expenseCount: 1,
              budget: null,
            },
          },
          'ILS',
        ),
      ],
    });
    expect(await screen.findAllByText('≈ ₪338.00')).toHaveLength(3); // trip total, you paid, the expense
    expect(screen.getByText('≈ ₪40.00')).toBeTruthy(); // the settlement
    expect(screen.getByText('≈ +₪40.00')).toBeTruthy(); // your balance, signed
    expect(screen.getByText('Also in ILS · Change')).toBeTruthy();
    expect(screen.getByText(/≈ ILS at today’s rate/)).toBeTruthy();
  });

  test('home currency: offers to show amounts in yours when none is set', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses()] });
    fireEvent.press(await screen.findByText('Show amounts in your currency'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/trips/[id]/expenses/currency',
      params: { id: trip.id },
    });
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [failing(TripExpensesDocument, { id: trip.id })],
    });
    expect(await screen.findByText("We couldn't load expenses.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});

describe('Expenses · Spending stats', () => {
  const stay = { ...dinner, id: 'expense-3', description: 'Hostel', category: 'Stay' };
  const withStats = () =>
    expenses({
      expenses: [dinner, stay],
      expenseSummary: {
        __typename: 'ExpenseSummary',
        total: '169.00',
        viewerPaid: '169.00',
        viewerBalance: '0.00',
        expenseCount: 2,
        budget: null,
        stats: {
          __typename: 'SpendingStats',
          ...NO_DAYS,
          total: '169.00',
          byCategory: [
            { __typename: 'CategorySpending', category: 'FOOD', amount: '84.50', percent: 50 },
            { __typename: 'CategorySpending', category: 'Stay', amount: '84.50', percent: 50 },
          ],
        },
      },
    });

  test('collapsed it names the top category; opened, a category bar filters the list', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [withStats()] });
    const toggle = await screen.findByRole('button', { name: /^Spending stats/ });
    expect(screen.getByText('Most on FOOD, 50%')).toBeTruthy();
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(toggle);
    const bar = screen.getByRole('button', { name: /^Stay, €84\.50, 50% of spending/ });
    expect(screen.getByText('Dinner at Taberna')).toBeTruthy();
    await fireEvent.press(bar);
    expect(screen.queryByText('Dinner at Taberna')).toBeNull();
    expect(screen.getByText('Hostel')).toBeTruthy();
    // Collapse again: the choice is remembered on the phone for the next tests.
    await fireEvent.press(screen.getByRole('button', { name: /^Spending stats/ }));
  });

  test('a link with ?stats=open opens it', async () => {
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockImplementation(() => ({ id: trip.id, stats: 'open' }));
    try {
      await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [withStats()] });
      const toggle = await screen.findByRole('button', { name: /^Spending stats/ });
      expect(toggle.props.accessibilityState).toMatchObject({ expanded: true });
      expect(screen.getByText('Tap a category to show only its expenses.')).toBeTruthy();
    } finally {
      linkParams.mockImplementation(() => ({ id: trip.id }));
    }
  });

  test('keeps describing the whole tab while the list is searched or filtered to a category', async () => {
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockImplementation(() => ({ id: trip.id, stats: 'open' }));
    try {
      await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [withStats()] });
      await fireEvent.changeText(await screen.findByLabelText('Search expenses'), 'hostel');
      expect(screen.queryByText('Dinner at Taberna')).toBeNull();
      expect(screen.getByText('Most on FOOD, 50%')).toBeTruthy();
      expect(screen.getByRole('button', { name: /^FOOD, €84\.50, 50% of spending/ })).toBeTruthy();
      await fireEvent.press(screen.getByText('Clear filters'));
      await fireEvent.press(screen.getByLabelText('Stay, 1 expense'));
      expect(screen.queryByText('Dinner at Taberna')).toBeNull();
      expect(screen.getByRole('button', { name: /^FOOD, €84\.50, 50% of spending/ })).toBeTruthy();
    } finally {
      linkParams.mockImplementation(() => ({ id: trip.id }));
    }
  });

  test('after a category tap it says what the list below shows, with a way to get there', async () => {
    const focusList = jest
      .spyOn(ReactNative.AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => undefined);
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockImplementation(() => ({ id: trip.id, stats: 'open' }));
    try {
      await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [withStats()] });
      await fireEvent.press(
        await screen.findByRole('button', { name: /^Stay, €84\.50, 50% of spending/ }),
      );
      expect(screen.getByText('1 Stay expense in the list below')).toBeTruthy();
      expect(screen.queryByText('Tap a category to show only its expenses.')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Show them' }));
      expect(focusList).toHaveBeenCalledWith(expect.anything(), 'focus');
      // A search that hides the category gets a way out.
      await fireEvent.changeText(screen.getByLabelText('Search expenses'), 'dinner');
      expect(screen.getByText('Your search or filters hide every Stay expense')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Clear search and filters' }));
      expect(screen.getByText('1 Stay expense in the list below')).toBeTruthy();
    } finally {
      focusList.mockRestore();
      linkParams.mockImplementation(() => ({ id: trip.id }));
    }
  });

  test('left out while the tab has no expenses', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses()] });
    expect(await screen.findByText(/No expenses yet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Spending stats/ })).toBeNull();
  });

  test('on Mine it counts my share, and a category bar filters my list', async () => {
    const souvenir = {
      ...dinner,
      id: 'expense-4',
      description: 'Fridge magnet',
      category: 'Souvenirs',
      amount: '12.00',
      tripAmount: '12.00',
      viewerShare: '12.00',
      personal: true,
    };
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockImplementation(() => ({ id: trip.id, tab: 'mine', stats: 'open' }));
    try {
      await renderScreen(<ExpensesScreen />, {
        inTrip: true,
        mocks: [
          expenses({
            expenses: [dinner],
            myExpenses: [{ ...dinner, viewerShare: '30.00' }, souvenir],
            mySpending: {
              __typename: 'MySpending',
              personal: '12.00',
              groupShare: '30.00',
              total: '42.00',
              budget: null,
              stats: {
                __typename: 'SpendingStats',
                ...NO_DAYS,
                total: '42.00',
                byCategory: [
                  {
                    __typename: 'CategorySpending',
                    category: 'FOOD',
                    amount: '30.00',
                    percent: 71,
                  },
                  {
                    __typename: 'CategorySpending',
                    category: 'Souvenirs',
                    amount: '12.00',
                    percent: 29,
                  },
                ],
              },
            },
          }),
        ],
      });
      expect(await screen.findByText('My expenses')).toBeTruthy();
      expect(screen.getByText('Most on FOOD, 71%')).toBeTruthy();
      expect(screen.getByText('Dinner at Taberna')).toBeTruthy();
      await fireEvent.press(
        screen.getByRole('button', { name: /^Souvenirs, €12\.00, 29% of spending/ }),
      );
      expect(screen.queryByText('Dinner at Taberna')).toBeNull();
      expect(screen.getByText('Fridge magnet')).toBeTruthy();
    } finally {
      linkParams.mockImplementation(() => ({ id: trip.id }));
    }
  });
});

import { describe, expect, test } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import ExpensesScreen, { TripExpensesDocument } from '../../app/(app)/trips/[id]/expenses/index';
import type { TripExpensesQuery } from '../gql/graphql';
import { failing, renderScreen, trip } from './render';

type Expenses = NonNullable<TripExpensesQuery['trip']>;

const expenses = (overrides: Partial<Expenses> = {}) => ({
  request: { query: TripExpensesDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        currency: 'EUR',
        expenseSummary: {
          __typename: 'ExpenseSummary',
          total: '0.00',
          viewerPaid: '0.00',
          viewerBalance: '0.00',
          expenseCount: 0,
        },
        expenses: [],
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
  tripAmount: '84.50',
  spentAt: '2030-05-02T20:00:00.000Z',
  viewerShare: '84.50',
  isSettlement: false,
  paidBy: { __typename: 'User', id: 'user-1', name: 'Maya Cohen' },
};

describe('Expenses', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses()] });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(3);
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
            total: '84.50',
            viewerPaid: '84.50',
            viewerBalance: '0.00',
            expenseCount: 1,
          },
        }),
      ],
    });
    expect(await screen.findByText('Dinner at Taberna')).toBeTruthy();
    expect(screen.getByText('1 total')).toBeTruthy();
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

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [failing(TripExpensesDocument, { id: trip.id })],
    });
    expect(await screen.findByText("We couldn't load expenses.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});

import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '../components/Toast';
import type { ExpensesQuery } from '../gql/graphql';
import { buildMemberIndex, type TripContext } from '../lib/trip';
import { ExpensesPage } from './ExpensesPage';
import { AddExpenseDocument, ExpensesDocument } from './expenses/queries';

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

const TRIP_ID = '00000000-0000-4000-8000-000000000001';
const me = { __typename: 'User' as const, id: 'u1', name: 'Ido' };

const context = {
  trip: {
    id: TRIP_ID,
    name: 'Lisbon',
    currency: 'EUR',
    timeZone: 'Europe/Lisbon',
    startDate: '2030-05-01',
    endDate: '2030-05-05',
    members: [{ role: 'OWNER', user: me }],
  },
  viewerId: me.id,
  memberIndex: buildMemberIndex([{ user: me }]),
  canEdit: true,
  isOwner: true,
} as unknown as TripContext;

const budget = {
  __typename: 'BudgetStatus' as const,
  total: '500.00',
  spent: '120.00',
  remaining: '380.00',
  daysLeft: 4,
  perDay: '95.00',
  leftToday: '95.00',
};

const expenses = {
  request: { query: ExpensesDocument, variables: { id: TRIP_ID } },
  result: {
    data: {
      __typename: 'Query',
      me: { __typename: 'User', id: me.id, homeCurrency: null },
      trip: {
        __typename: 'Trip',
        id: TRIP_ID,
        currency: 'EUR',
        budget: null,
        categories: [],
        homeRate: null,
        expenseSummary: {
          __typename: 'ExpenseSummary',
          total: '0.00',
          viewerPaid: '0.00',
          viewerBalance: '0.00',
          expenseCount: 0,
          budget: null,
          stats: { __typename: 'SpendingStats', ...NO_DAYS, total: '0.00', byCategory: [] },
        },
        expenses: [],
        myExpenses: [],
        mySpending: {
          __typename: 'MySpending',
          personal: '120.00',
          groupShare: '0.00',
          total: '120.00',
          budget,
          stats: { __typename: 'SpendingStats', ...NO_DAYS, total: '0.00', byCategory: [] },
        },
        balances: [],
        settlements: [],
      },
    } satisfies ExpensesQuery,
  },
};

// jsdom has no native dialog.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});

/** Shows where the page sent the browser, as the address bar would. */
function Address() {
  const { search } = useLocation();
  return <output aria-label="Address">{search}</output>;
}

const row = (id: string, description: string, category: string, amount: string) => ({
  __typename: 'Expense' as const,
  id,
  description,
  category,
  amount,
  currency: 'EUR',
  exchangeRate: '1',
  tripAmount: amount,
  homeAmount: null,
  splitMethod: 'EQUAL' as const,
  spentAt: '2030-05-02T12:00:00.000Z',
  viewerShare: amount,
  isSettlement: false,
  personal: false,
  excludeFromBudget: false,
  paidBy: me,
  splits: [],
});

const category = (name: string, amount: string, percent: number) => ({
  __typename: 'CategorySpending' as const,
  category: name,
  amount,
  percent,
});

/** A trip with two shared expenses, so the Group tab has stats. */
const spent = {
  ...expenses,
  result: {
    data: {
      ...expenses.result.data,
      trip: {
        ...expenses.result.data.trip,
        expenseSummary: {
          ...expenses.result.data.trip.expenseSummary,
          total: '100.00',
          expenseCount: 2,
          stats: {
            __typename: 'SpendingStats' as const,
            ...NO_DAYS,
            total: '100.00',
            byCategory: [category('Food', '60.00', 60), category('Stay', '40.00', 40)],
          },
        },
        expenses: [row('e1', 'Dinner', 'Food', '60.00'), row('e2', 'Hostel', 'Stay', '40.00')],
      },
    } satisfies ExpensesQuery,
  },
};

/** The same trip seen from Mine: my personal souvenir whole and my share of dinner. */
const mineSpent = {
  ...spent,
  result: {
    data: {
      ...spent.result.data,
      trip: {
        ...spent.result.data.trip,
        myExpenses: [
          { ...row('e1', 'Dinner', 'Food', '60.00'), viewerShare: '30.00' },
          { ...row('e3', 'Fridge magnet', 'Souvenirs', '12.00'), personal: true },
        ],
        mySpending: {
          ...spent.result.data.trip.mySpending,
          personal: '12.00',
          groupShare: '30.00',
          total: '42.00',
          stats: {
            __typename: 'SpendingStats' as const,
            ...NO_DAYS,
            total: '42.00',
            byCategory: [category('Food', '30.00', 71), category('Souvenirs', '12.00', 29)],
          },
        },
      },
    } satisfies ExpensesQuery,
  },
};

/** The trip after a €25 coffee is added: the API's stats now count it. */
const spentAfterCoffee = {
  ...spent,
  result: {
    data: {
      ...spent.result.data,
      trip: {
        ...spent.result.data.trip,
        expenseSummary: {
          ...spent.result.data.trip.expenseSummary,
          total: '125.00',
          expenseCount: 3,
          stats: {
            ...spent.result.data.trip.expenseSummary.stats,
            total: '125.00',
            byCategory: [category('Food', '85.00', 68), category('Stay', '40.00', 32)],
          },
        },
        expenses: [row('e4', 'Coffee', 'Food', '25.00'), ...spent.result.data.trip.expenses],
      },
    } satisfies ExpensesQuery,
  },
};

const addsCoffee = {
  request: { query: AddExpenseDocument, variables: () => true },
  result: { data: { addExpense: { __typename: 'Expense' as const, id: 'e4' } } },
};

type Mock =
  | typeof expenses
  | typeof spent
  | typeof mineSpent
  | typeof failed
  | typeof spentAfterCoffee
  | typeof addsCoffee;

const failed = {
  request: { query: ExpensesDocument, variables: { id: TRIP_ID } },
  error: new Error('Network down'),
};

function openAt(search: string, mock: Mock | Mock[] = expenses) {
  render(
    <MockedProvider mocks={Array.isArray(mock) ? mock : [mock]}>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/trips/${TRIP_ID}/expenses${search}`]}>
          <Routes>
            <Route path="/trips/:tripId" element={<Outlet context={context} />}>
              <Route
                path="expenses"
                element={
                  <>
                    <ExpensesPage />
                    <Address />
                  </>
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </MockedProvider>,
  );
}

describe('Expenses page links', () => {
  it('opens on Group without a tab in the link', async () => {
    openAt('');
    expect(await screen.findByRole('tab', { name: 'Group', selected: true })).toBeTruthy();
    expect(screen.queryByText('My trip')).toBeNull();
  });

  it('opens Mine from ?tab=mine', async () => {
    openAt('?tab=mine');
    expect(await screen.findByText('My trip')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mine', selected: true })).toBeTruthy();
  });

  it('opens my own budget from ?my-budget, over Mine', async () => {
    openAt('?tab=mine&my-budget');
    expect(await screen.findByRole('dialog', { name: 'Change my budget' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mine', selected: true })).toBeTruthy();
  });

  it('puts the tab in the address, so Back and a shared link keep it', async () => {
    openAt('');
    fireEvent.click(await screen.findByRole('tab', { name: 'Mine' }));
    expect(screen.getByRole('status', { name: 'Address' }).textContent).toBe('?tab=mine');
    fireEvent.click(screen.getByRole('tab', { name: 'Group' }));
    expect(screen.getByRole('status', { name: 'Address' }).textContent).toBe('');
  });
});

describe('Spending stats on the Group tab', () => {
  beforeEach(() => localStorage.clear());

  it('keeps a row for the section while the page loads', async () => {
    openAt('', spent);
    expect(screen.getByTestId('spending-stats-loading')).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Spending stats' })).toBeTruthy();
    expect(screen.queryByTestId('spending-stats-loading')).toBeNull();
  });

  it('shows the page error with Try again when the stats fail to load, and the section once they do', async () => {
    openAt('', [failed, spent]);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't load expenses.");
    expect(screen.queryByRole('region', { name: 'Spending stats' })).toBeNull();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Spending stats' })).toBeTruthy();
  });

  it('opens from ?stats=open, and a category bar filters the list', async () => {
    openAt('?stats=open', spent);
    const section = await screen.findByRole('region', { name: 'Spending stats' });
    const stay = within(section).getByRole('button', { name: /^Stay/ });
    expect(screen.getByRole('button', { name: /Spending stats/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getAllByText('Dinner').length).toBeGreaterThan(0);
    fireEvent.click(stay);
    expect(screen.queryAllByText('Dinner')).toHaveLength(0);
    expect(screen.getAllByText('Hostel').length).toBeGreaterThan(0);
  });

  it('takes keyboard focus to the list with Show them, and clears a search that hides the category', async () => {
    openAt('?stats=open', spent);
    const section = await screen.findByRole('region', { name: 'Spending stats' });
    fireEvent.change(screen.getByPlaceholderText('Search expenses'), {
      target: { value: 'Dinner' },
    });
    fireEvent.click(within(section).getByRole('button', { name: /^Stay/ }));
    expect(within(section).getByRole('status')).toHaveTextContent(
      'Your search or filters hide every Stay expense',
    );
    fireEvent.click(within(section).getByRole('button', { name: 'Clear search and filters' }));
    expect(screen.getByPlaceholderText('Search expenses')).toHaveValue('');
    expect(screen.getAllByText('Hostel').length).toBeGreaterThan(0);
    fireEvent.click(within(section).getByRole('button', { name: 'Show them' }));
    expect(screen.getByRole('region', { name: 'Expense list' })).toHaveFocus();
  });

  it('keeps describing the whole tab while the list is searched or filtered to a category', async () => {
    openAt('?stats=open', spent);
    const section = await screen.findByRole('region', { name: 'Spending stats' });
    fireEvent.change(screen.getByPlaceholderText('Search expenses'), {
      target: { value: 'Hostel' },
    });
    expect(screen.queryAllByText('Dinner')).toHaveLength(0);
    expect(within(section).getByText('Most on Food, 60%')).toBeTruthy();
    expect(within(section).getByRole('button', { name: /^Food/ })).toBeTruthy();
    expect(within(section).getByRole('button', { name: /^Food.*€60\.00/ })).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Search expenses'), { target: { value: '' } });
    const pills = screen.getByRole('group', { name: 'Filter by category' });
    fireEvent.click(within(pills).getByRole('button', { name: /^Stay/ }));
    expect(screen.queryAllByText('Dinner')).toHaveLength(0);
    expect(within(section).getByRole('button', { name: /^Food/ })).toBeTruthy();
    expect(within(section).getByRole('button', { name: /^Food.*€60\.00/ })).toBeTruthy();
  });

  it('counts a newly saved expense once the form closes', async () => {
    openAt('?stats=open', [spent, addsCoffee, spentAfterCoffee]);
    const section = await screen.findByRole('region', { name: 'Spending stats' });
    expect(within(section).getByText('Most on Food, 60%')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Add expense/ }));
    const form = await screen.findByRole('dialog');
    fireEvent.change(within(form).getByLabelText(/^Amount/), { target: { value: '25' } });
    fireEvent.change(within(form).getByLabelText(/Description/), { target: { value: 'Coffee' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save expense' }));
    expect(await within(section).findByText('Most on Food, 68%')).toBeTruthy();
    expect(within(section).getByRole('button', { name: /^Food.*€85\.00/ })).toBeTruthy();
  });

  it('is left out while the tab has no expenses', async () => {
    openAt('');
    expect(await screen.findByText('No expenses yet')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Spending stats' })).toBeNull();
  });
});

describe('Spending stats on the Mine tab', () => {
  beforeEach(() => localStorage.clear());

  it('shows my share by category, and a category bar filters my list', async () => {
    openAt('?tab=mine&stats=open', mineSpent);
    const section = await screen.findByRole('region', { name: 'Spending stats' });
    expect(within(section).getByText('Most on Food, 71%')).toBeTruthy();
    expect(within(section).queryByRole('button', { name: /^Stay/ })).toBeNull();
    expect(screen.getAllByText('Dinner').length).toBeGreaterThan(0);
    fireEvent.click(within(section).getByRole('button', { name: /^Souvenirs/ }));
    expect(screen.queryAllByText('Dinner')).toHaveLength(0);
    expect(screen.getAllByText('Fridge magnet').length).toBeGreaterThan(0);
  });

  it('is left out while I have no expenses', async () => {
    openAt('?tab=mine&stats=open');
    expect(await screen.findByText('My trip')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Spending stats' })).toBeNull();
  });
});

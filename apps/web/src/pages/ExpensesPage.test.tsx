import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router';
import { beforeAll, describe, expect, it } from 'vitest';
import { ToastProvider } from '../components/Toast';
import type { ExpensesQuery } from '../gql/graphql';
import { buildMemberIndex, type TripContext } from '../lib/trip';
import { ExpensesPage } from './ExpensesPage';
import { ExpensesDocument } from './expenses/queries';

const TRIP_ID = '00000000-0000-4000-8000-000000000001';
const me = { __typename: 'User' as const, id: 'u1', name: 'Ido' };

const context = {
  trip: {
    id: TRIP_ID,
    name: 'Lisbon',
    currency: 'EUR',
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
        homeRate: null,
        expenseSummary: {
          __typename: 'ExpenseSummary',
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
          personal: '120.00',
          groupShare: '0.00',
          total: '120.00',
          budget,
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

function openAt(search: string) {
  render(
    <MockedProvider mocks={[expenses]}>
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

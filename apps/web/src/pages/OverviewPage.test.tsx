import { MockedProvider } from '@apollo/client/testing/react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../components/Toast';
import { buildMemberIndex, type TripContext } from '../lib/trip';
import { OverviewPage } from './OverviewPage';
import { TripOverviewDocument } from './overview/queries';

const TRIP_ID = '00000000-0000-4000-8000-000000000002';
const me = { id: 'u1', name: 'Ido Weissman', email: 'ido@example.test' };

// A trip that is on now: the panel says what is left today (and hides once a trip has ended).
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const context = {
  trip: {
    id: TRIP_ID,
    name: 'Lisbon',
    destination: 'Lisbon, Portugal',
    currency: 'EUR',
    timeZone: 'Europe/Lisbon',
    startDate: day(-2),
    endDate: day(2),
    myRole: 'OWNER',
    voteThreshold: 2,
    proposalCounts: { proposed: 0, scheduled: 0 },
    bookingStats: { total: 0, needsDetails: 0 },
    members: [{ role: 'OWNER', joinedAt: '2026-01-01', user: me }],
  },
  viewerId: me.id,
  memberIndex: buildMemberIndex([{ user: me }]),
  canEdit: true,
  isOwner: true,
} as unknown as TripContext;

type Figures = { remaining: string; perDay: string | null; leftToday: string | null } | null;

function openOverview({ group, mine }: { group: Figures; mine: Figures }) {
  const figures = (b: Figures) => b && { __typename: 'BudgetStatus', ...b };
  const overview = {
    request: { query: TripOverviewDocument, variables: { id: TRIP_ID } },
    result: {
      data: {
        trip: {
          __typename: 'Trip',
          id: TRIP_ID,
          days: [],
          upNext: null,
          reminders: [],
          setup: {
            __typename: 'TripSetup',
            hasBookings: true,
            hasInvited: true,
            hasExpenses: true,
            hidden: true,
          },
          expenseSummary: {
            __typename: 'ExpenseSummary',
            total: '300.00',
            viewerBalance: '0.00',
            viewerPaid: '100.00',
            expenseCount: 3,
            budget: figures(group),
          },
          mySpending: { __typename: 'MySpending', budget: figures(mine) },
        },
      },
    },
  };
  render(
    <MockedProvider mocks={[overview]}>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/trips/${TRIP_ID}/overview`]}>
          <Routes>
            <Route path="/trips/:tripId" element={<Outlet context={context} />}>
              <Route path="overview" element={<OverviewPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </MockedProvider>,
  );
}

/** The balance panel, a link to Expenses, read as one person hears it. */
const panel = async () => (await screen.findByRole('link', { name: 'Your balance' })).textContent;

describe('Overview balance panel budgets', () => {
  it("shows the viewer's own budget under the group's", async () => {
    openOverview({
      group: { remaining: '2000.00', perDay: '400.00', leftToday: '250.00' },
      mine: { remaining: '500.00', perDay: '100.00', leftToday: '16.20' },
    });
    const text = await panel();
    expect(text).toContain('Left today€250.00');
    expect(text).toContain('Your budget€16.20 left today');
    expect(text!.indexOf('Left today')).toBeLessThan(text!.indexOf('Your budget'));
  });

  it("shows the viewer's own budget alone when the group has none", async () => {
    openOverview({
      group: null,
      mine: { remaining: '500.00', perDay: '100.00', leftToday: '-4.00' },
    });
    const text = await panel();
    expect(text).toContain('Your budget−€4.00 left today');
    expect(text).not.toContain('Left today');
  });

  it('shows no budget line for a viewer without a budget', async () => {
    openOverview({
      group: { remaining: '2000.00', perDay: '400.00', leftToday: '250.00' },
      mine: null,
    });
    const text = await panel();
    expect(text).toContain('Left today€250.00');
    expect(text).not.toContain('Your budget');
  });
});

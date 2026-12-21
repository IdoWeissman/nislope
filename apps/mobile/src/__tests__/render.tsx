import type { MockLink } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { render } from '@testing-library/react-native';
import type { DocumentNode } from 'graphql';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '../components/Toast';
import { TripDatesCheckDocument } from '../components/TripDates';
import type { TripDatesCheckQuery } from '../gql/graphql';
import { createCaptureStore, memoryKeyValue, type CaptureStore } from '../lib/capturedPayments';
import { CaptureStoreProvider } from '../lib/captureStore';
import { TripContext, type TripContextValue, type TripShell } from '../lib/trip';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/** The trip every tab test runs inside (as the trip layout would provide it). */
export const trip: TripShell = {
  __typename: 'Trip',
  id: 'trip-1',
  name: 'Lisbon with the crew',
  destination: 'Lisbon, Portugal',
  startDate: '2030-05-01',
  endDate: '2030-05-05',
  currency: 'EUR',
  myRole: 'OWNER',
  timeZone: 'Europe/Lisbon',
  proposalCounts: { __typename: 'ProposalCounts', proposed: 0, scheduled: 0 },
  bookingStats: { __typename: 'BookingStats', total: 0, needsDetails: 0 },
  members: [
    {
      __typename: 'TripMember',
      role: 'OWNER',
      user: { __typename: 'User', id: 'user-1', name: 'Maya Cohen', email: 'maya@example.com' },
    },
  ],
};

export const tripContext: TripContextValue = {
  trip,
  viewerId: 'user-1',
  canEdit: true,
  isOwner: true,
};

/** Renders a screen with mocked GraphQL responses, safe-area insets, toasts and (optionally) a trip. */
export function renderScreen(
  ui: ReactElement,
  {
    mocks = [],
    inTrip = false,
    context = tripContext,
    captureStore,
  }: {
    mocks?: MockLink.MockedResponse[];
    inTrip?: boolean;
    context?: TripContextValue;
    /** Captured payments on the phone (the in-memory fake from capturedPayments.ts). */
    captureStore?: CaptureStore;
  } = {},
) {
  const phone = captureStore ?? createCaptureStore(memoryKeyValue());
  // A wrapper, so `rerender(ui)` keeps the providers.
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <MockedProvider mocks={mocks}>
        <CaptureStoreProvider store={phone}>
          <ToastProvider>
            {inTrip ? (
              <TripContext.Provider value={context}>{children}</TripContext.Provider>
            ) : (
              children
            )}
          </ToastProvider>
        </CaptureStoreProvider>
      </MockedProvider>
    </SafeAreaProvider>
  );
  return render(ui, { wrapper });
}

/** A response that fails the way a dropped connection does. */
export const networkError = new Error('Network request failed');

/** Mocks `query` with `variables` to fail like a dropped connection. */
export const failing = (
  query: DocumentNode,
  variables?: Record<string, unknown>,
): MockLink.MockedResponse => ({
  request: { query, variables },
  error: networkError,
});

/** The trip-dates check that the booking and itinerary screens make: nothing outside the trip. */
export const tripDatesFit: MockLink.MockedResponse = {
  request: { query: TripDatesCheckDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        startDate: trip.startDate,
        endDate: trip.endDate,
        nearMissBookings: [],
        outsideBookings: [],
        datesToFit: null,
      },
    } satisfies TripDatesCheckQuery,
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

/** Spending stats with nothing in them, for TripExpenses mocks that aren't about the stats. */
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

export const NO_STATS = {
  __typename: 'SpendingStats' as const,
  ...NO_DAYS,
  total: '0.00',
  byCategory: [],
};

import { describe, expect, test } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import OverviewScreen, {
  DayAgendaDocument,
  TripOverviewDocument,
} from '../../app/(app)/trips/[id]/overview';
import type { DayAgendaQuery, TripOverviewQuery } from '../gql/graphql';
import { failing, renderScreen, trip, tripContext, tripDatesFit } from './render';

const day = { __typename: 'Day' as const, id: 'day-1', date: '2030-05-01', position: 0 };

type OverviewBudget = NonNullable<TripOverviewQuery['trip']>['expenseSummary']['budget'];
const overviewWith = (budget: OverviewBudget, myBudget: OverviewBudget = null) => ({
  request: { query: TripOverviewDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        days: [day],
        upNext: null,
        reminders: [],
        expenseSummary: {
          __typename: 'ExpenseSummary',
          total: '0.00',
          viewerBalance: '0.00',
          viewerPaid: '0.00',
          expenseCount: 0,
          budget,
        },
        mySpending: { __typename: 'MySpending', budget: myBudget },
      },
    } satisfies TripOverviewQuery,
  },
});
const overview = overviewWith(null);

const emptyAgenda = {
  request: { query: DayAgendaDocument, variables: { id: trip.id, dayId: day.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, agenda: [] },
    } satisfies DayAgendaQuery,
  },
};

describe('Overview', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overview, emptyAgenda, tripDatesFit],
    });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(3);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty day: says nothing is planned yet', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overview, emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
  });

  test("budget: today's share sits in the balance panel", async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [
        overviewWith({
          __typename: 'BudgetStatus',
          remaining: '900.00',
          perDay: '300.00',
          leftToday: '27.80',
        }),
        emptyAgenda,
        tripDatesFit,
      ],
    });
    expect(await screen.findByText('Left today')).toBeTruthy();
    expect(screen.getByText('€27.80')).toBeTruthy();
  });

  test('personal budget: "Your budget" under the group\'s, or alone without one', async () => {
    const mine = {
      __typename: 'BudgetStatus' as const,
      remaining: '400.00',
      perDay: '130.00',
      leftToday: '16.20',
    };
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overviewWith(null, mine), emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Your budget')).toBeTruthy();
    expect(screen.getByText('€16.20 left today')).toBeTruthy();
    expect(screen.queryByText('Left today')).toBeNull();
  });

  test('personal budget: "Your budget" is gone once the trip has ended', async () => {
    const mine = {
      __typename: 'BudgetStatus' as const,
      // Overspent: the line would say "€30.00 over" were the trip still on.
      remaining: '-30.00',
      perDay: null,
      leftToday: null,
    };
    const ended = { ...trip, startDate: '2020-05-01', endDate: '2020-05-05' };
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      context: { ...tripContext, trip: ended },
      mocks: [overviewWith(null, mine), emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByText('That was 5 days in Lisbon')).toBeTruthy();
    expect(screen.queryByText('Your budget')).toBeNull();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [failing(TripOverviewDocument, { id: trip.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load the trip overview.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});

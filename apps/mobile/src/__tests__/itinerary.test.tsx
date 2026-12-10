import { describe, expect, test } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import ItineraryScreen, {
  ItineraryAgendaDocument,
  ItineraryDaysDocument,
} from '../../app/(app)/trips/[id]/itinerary';
import type { ItineraryAgendaQuery, ItineraryDaysQuery } from '../gql/graphql';
import { failing, renderScreen, trip, tripDatesFit } from './render';

const day = {
  __typename: 'Day' as const,
  id: 'day-1',
  date: '2030-05-01',
  position: 0,
  activities: [],
  stay: null,
  carRental: null,
  bookingEntries: [],
};

const days = {
  request: { query: ItineraryDaysDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, days: [day], unplannedActivities: [] },
    } satisfies ItineraryDaysQuery,
  },
};

// A day between check-in and check-out, and between the car's pick-up and return.
const midTrip = {
  ...days,
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        days: [
          {
            ...day,
            stay: {
              __typename: 'StayNight' as const,
              night: 3,
              nights: 5,
              isCheckIn: false,
              isCheckOut: false,
              booking: {
                __typename: 'Booking' as const,
                id: 'stay-1',
                title: 'Casa do Largo',
                place: null,
              },
            },
            carRental: {
              __typename: 'CarRentalDay' as const,
              day: 2,
              days: 3,
              isPickUp: false,
              isDropOff: false,
              booking: {
                __typename: 'Booking' as const,
                id: 'car-1',
                title: 'Car rental · Drive Example',
                endLocal: '2030-05-02T14:00',
              },
            },
          },
        ],
        unplannedActivities: [],
      },
    } satisfies ItineraryDaysQuery,
  },
};

const emptyAgenda = {
  request: { query: ItineraryAgendaDocument, variables: { id: trip.id, dayId: day.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, agenda: [] },
    } satisfies ItineraryAgendaQuery,
  },
};

describe('Itinerary', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, emptyAgenda, tripDatesFit],
    });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(2);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty day: invites the first plan', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
    expect(screen.getByText('Add a plan')).toBeTruthy();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [failing(ItineraryDaysDocument, { id: trip.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load the itinerary.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('error loading the day: says which part failed', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, failing(ItineraryAgendaDocument, { id: trip.id, dayId: day.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load this day's plan.")).toBeTruthy();
  });

  test('a day mid-stay and mid-rental: says which night and which car day', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [midTrip, emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByLabelText('Stay: Night 3 of 5 · Casa do Largo')).toBeTruthy();
    expect(
      screen.getByLabelText(
        'Rental car: Day 2 of 3 · Car rental · Drive Example · return Thu, May 2',
      ),
    ).toBeTruthy();
  });
});

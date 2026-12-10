import { describe, expect, test } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import BookingsScreen, { BookingListDocument } from '../../app/(app)/trips/[id]/bookings/index';
import type { BookingListQuery } from '../gql/graphql';
import { failing, renderScreen, trip, tripDatesFit } from './render';

const bookings = (list: NonNullable<BookingListQuery['trip']>['bookings']) => ({
  request: { query: BookingListDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, bookings: list },
    } satisfies BookingListQuery,
  },
});

const hotel: NonNullable<BookingListQuery['trip']>['bookings'][number] = {
  __typename: 'Booking',
  id: 'booking-1',
  type: 'STAY',
  status: 'CONFIRMED',
  title: 'Casa do Largo',
  provider: 'Booking.com',
  confirmationCode: 'ABC123',
  bookingUrl: null,
  startLocal: '2030-05-01T15:00',
  endLocal: '2030-05-05T11:00',
  price: '640.00',
  currency: 'EUR',
  travellers: 4,
  missingFields: [],
  segments: [],
  attachments: [],
};

describe('Bookings', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<BookingsScreen />, { inTrip: true, mocks: [bookings([]), tripDatesFit] });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(2);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty: invites the first booking', async () => {
    await renderScreen(<BookingsScreen />, { inTrip: true, mocks: [bookings([]), tripDatesFit] });
    expect(await screen.findByText(/No bookings yet/)).toBeTruthy();
    expect(screen.getByText('Add your first booking')).toBeTruthy();
  });

  test('loaded: lists the booking', async () => {
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [bookings([hotel]), tripDatesFit],
    });
    expect((await screen.findAllByText(/Casa do Largo/)).length).toBeGreaterThan(0);
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [failing(BookingListDocument, { id: trip.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load the bookings.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});

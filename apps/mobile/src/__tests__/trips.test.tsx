import { describe, expect, test } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import TripsScreen from '../../app/(app)/index';
import { TripsDocument } from '../lib/trips';
import type { TripsQuery } from '../gql/graphql';
import { MeDocument } from '../lib/useMe';
import { networkError, renderScreen } from './render';

const me = {
  request: { query: MeDocument },
  result: {
    data: {
      me: {
        __typename: 'User' as const,
        id: 'user-1',
        name: 'Maya Cohen',
        email: 'maya@example.com',
        signInMethods: [],
        language: null,
      },
    },
  },
};

const trips = (list: TripsQuery['trips']) => ({
  request: { query: TripsDocument },
  result: { data: { __typename: 'Query', trips: list } satisfies TripsQuery },
});

const lisbon: TripsQuery['trips'][number] = {
  __typename: 'Trip',
  id: 'trip-1',
  name: 'Lisbon with the crew',
  destination: 'Lisbon, Portugal',
  startDate: '2030-05-01',
  endDate: '2030-05-05',
  proposalCounts: { __typename: 'ProposalCounts', proposed: 2, scheduled: 3 },
  members: [{ __typename: 'TripMember', user: { __typename: 'User', id: 'user-1', name: 'Maya' } }],
};

describe('Your trips', () => {
  test('loading: skeletons, no error and no counts yet', async () => {
    await renderScreen(<TripsScreen />, { mocks: [me, trips([lisbon])] });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(2);
    expect(screen.queryByText(/upcoming ·/)).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('loaded: shows the trip and its counts', async () => {
    await renderScreen(<TripsScreen />, { mocks: [me, trips([lisbon])] });
    expect(await screen.findByText('Lisbon with the crew')).toBeTruthy();
    expect(screen.getByText('1 upcoming · 0 past')).toBeTruthy();
    expect(screen.getByText(/3 activities ·/)).toBeTruthy();
  });

  test('empty: says how to plan a trip', async () => {
    await renderScreen(<TripsScreen />, { mocks: [me, trips([])] });
    expect(await screen.findByText(/No trips yet\. Plan one and invite the group/)).toBeTruthy();
    expect(screen.getByText('Plan a new trip')).toBeTruthy();
    expect(screen.getByText('New trip')).toBeTruthy();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<TripsScreen />, {
      mocks: [me, { request: { query: TripsDocument }, error: networkError }],
    });
    expect(await screen.findByText("We couldn't load your trips.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});

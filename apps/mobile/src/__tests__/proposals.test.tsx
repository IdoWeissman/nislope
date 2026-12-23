import { describe, expect, test } from '@jest/globals';
import { fireEvent, screen, within } from '@testing-library/react-native';
import ProposalsScreen, { ProposalListDocument } from '../../app/(app)/trips/[id]/proposals';
import type { ProposalListQuery } from '../gql/graphql';
import { failing, renderScreen, trip } from './render';

type Proposal = NonNullable<ProposalListQuery['trip']>['proposals'][number];
const variables = { id: trip.id, status: 'PROPOSED' };

const proposals = (list: Proposal[]) => ({
  request: { query: ProposalListDocument, variables },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        voteThreshold: 2,
        proposalCounts: {
          __typename: 'ProposalCounts',
          proposed: list.length,
          scheduled: 0,
          declined: 0,
        },
        days: [],
        proposals: list,
      },
    } satisfies ProposalListQuery,
  },
});

const tram: Proposal = {
  __typename: 'Activity',
  id: 'activity-1',
  title: 'Ride tram 28',
  description: null,
  location: 'Martim Moniz',
  costPerPerson: '3.00',
  status: 'PROPOSED',
  createdAt: '2026-11-01T10:00:00.000Z',
  voteCount: 1,
  viewerHasVoted: true,
  voters: [{ __typename: 'User', id: 'user-1', name: 'Maya Cohen' }],
  createdBy: { __typename: 'User', id: 'user-1', name: 'Maya Cohen' },
};

describe('Proposals', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<ProposalsScreen />, { inTrip: true, mocks: [proposals([])] });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(3);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty: invites the first idea', async () => {
    await renderScreen(<ProposalsScreen />, { inTrip: true, mocks: [proposals([])] });
    expect(await screen.findByText(/No open proposals/)).toBeTruthy();
    expect(screen.getByText('Propose an idea')).toBeTruthy();
  });

  test('loaded: lists the proposal', async () => {
    await renderScreen(<ProposalsScreen />, { inTrip: true, mocks: [proposals([tram])] });
    expect(await screen.findByText('Ride tram 28')).toBeTruthy();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<ProposalsScreen />, {
      inTrip: true,
      mocks: [failing(ProposalListDocument, variables)],
    });
    expect(await screen.findByText("We couldn't load proposals.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('proposing: a failure is said in the sheet, which stays open with what was typed', async () => {
    await renderScreen(<ProposalsScreen />, { inTrip: true, mocks: [proposals([tram])] });
    await fireEvent.press(await screen.findByText('Propose'));
    await fireEvent.changeText(screen.getByLabelText('What'), 'Surf lesson');
    // No mocked answer, so the request fails.
    await fireEvent.press(screen.getByText('Submit for a vote'));
    const alert = await screen.findByRole('alert');
    expect(within(screen.getByTestId('sheet')).getByRole('alert')).toBe(alert);
    expect(screen.getByDisplayValue('Surf lesson')).toBeTruthy();
  });

  test('proposing: closing asks before throwing away what was typed', async () => {
    await renderScreen(<ProposalsScreen />, { inTrip: true, mocks: [proposals([tram])] });
    await fireEvent.press(await screen.findByText('Propose'));
    await fireEvent.changeText(screen.getByLabelText('What'), 'Surf lesson');
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(screen.getByText('Discard what you typed?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Keep editing'));
    expect(screen.getByDisplayValue('Surf lesson')).toBeTruthy();
  });

  test('proposing: with nothing typed it just closes', async () => {
    await renderScreen(<ProposalsScreen />, { inTrip: true, mocks: [proposals([tram])] });
    await fireEvent.press(await screen.findByText('Propose'));
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(screen.queryByTestId('sheet')).toBeNull();
  });
});

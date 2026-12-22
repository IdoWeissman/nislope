import { describe, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react-native';
import type { CaptureTripsQuery } from '../gql/graphql';
import { CaptureTripsDocument, useKeepCaptureContext } from '../lib/captureContext';
import { createCaptureStore, memoryKeyValue } from '../lib/capturedPayments';
import { renderScreen } from './render';

function KeepContext() {
  useKeepCaptureContext();
  return null;
}

const trips = {
  request: { query: CaptureTripsDocument },
  result: {
    data: {
      __typename: 'Query',
      me: { __typename: 'User', id: 'user-1', homeCurrency: 'ILS' },
      trips: [
        {
          __typename: 'Trip',
          id: 'trip-1',
          name: 'Lisbon',
          startDate: '2030-05-01',
          endDate: '2030-05-05',
          timeZone: 'Europe/Lisbon',
          currency: 'EUR',
          myRole: 'OWNER',
        },
      ],
    } satisfies CaptureTripsQuery,
  },
};

describe('the trips context capture keeps on the phone', () => {
  test('is saved as loaded from Nislope once the trips arrive', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await renderScreen(<KeepContext />, { mocks: [trips], captureStore: store });
    await waitFor(async () => expect((await store.context())?.refreshed).toBe(true));
    expect((await store.context())?.trips.map((t) => t.id)).toEqual(['trip-1']);
  });

  test('is not marked loaded when Nislope can’t be reached', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext({ homeCurrency: null, trips: [] });
    await renderScreen(<KeepContext />, {
      mocks: [{ request: { query: CaptureTripsDocument }, error: new Error('offline') }],
      captureStore: store,
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await store.context())?.refreshed).toBeUndefined();
  });
});

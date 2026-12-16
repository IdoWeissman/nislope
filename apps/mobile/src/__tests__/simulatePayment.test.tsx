import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import SettingsScreen, { SettingsScreenDocument } from '../../app/(app)/settings';
import type { SettingsScreenQuery } from '../gql/graphql';
import { createCaptureStore, memoryKeyValue } from '../lib/capturedPayments';
import * as DevTools from '../lib/devTools';
import * as Notifications from 'expo-notifications';
import { renderScreen } from './render';

jest.mock('../lib/devTools', () => ({ canSimulatePayments: jest.fn(() => true) }));

const settings = {
  request: { query: SettingsScreenDocument },
  result: {
    data: {
      __typename: 'Query',
      me: {
        __typename: 'User',
        id: 'user-1',
        name: 'Maya Cohen',
        email: 'maya@example.com',
        signInMethods: ['PASSWORD'],
        homeCurrency: 'ILS',
      },
    } satisfies SettingsScreenQuery,
  },
};

/** A phone that knows one trip, under way today in Lisbon. */
async function phoneOnATrip() {
  const store = createCaptureStore(memoryKeyValue());
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());
  await store.saveContext({
    homeCurrency: 'ILS',
    trips: [
      {
        id: 'trip-1',
        startDate: today,
        endDate: today,
        timeZone: 'Europe/Lisbon',
        currency: 'EUR',
        role: 'OWNER',
      },
    ],
  });
  return store;
}

describe('Settings · Simulate a payment (development builds)', () => {
  test('captures a made-up Wallet payment into the trip’s To review', async () => {
    const store = await phoneOnATrip();
    await renderScreen(<SettingsScreen />, { mocks: [settings], captureStore: store });
    await fireEvent.press(await screen.findByRole('button', { name: 'Simulate a payment' }));
    expect(await screen.findByText(/Captured €23\.40 at Café Roma/)).toBeTruthy();
    await waitFor(async () => expect(await store.list('trip-1')).toHaveLength(1));
  });

  test('asks to show notifications, then asks what the payment was', async () => {
    const store = await phoneOnATrip();
    await renderScreen(<SettingsScreen />, { mocks: [settings], captureStore: store });
    await fireEvent.press(await screen.findByRole('button', { name: 'Simulate a payment' }));
    await waitFor(() => expect(Notifications.scheduleNotificationAsync).toHaveBeenCalled());
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
    const [payment] = await store.list('trip-1');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: `captured-${payment!.id}`,
        content: expect.objectContaining({
          title: '€23.40 at Café Roma',
          body: 'Personal, Shared, or Not a trip expense?',
          data: { capturedId: payment!.id, tripId: 'trip-1' },
          categoryIdentifier: 'captured-personalFirst',
        }),
      }),
    );
  });

  test('says so when no trip is on today', async () => {
    await renderScreen(<SettingsScreen />, {
      mocks: [settings],
      captureStore: createCaptureStore(memoryKeyValue()),
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'Simulate a payment' }));
    expect(await screen.findByText(/No trip is on today/)).toBeTruthy();
  });

  test('is not there in store builds', async () => {
    jest.mocked(DevTools.canSimulatePayments).mockReturnValue(false);
    await renderScreen(<SettingsScreen />, { mocks: [settings] });
    expect(await screen.findByText('maya@example.com')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Simulate a payment' })).toBeNull();
  });
});

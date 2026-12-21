import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import SettingsScreen, { SettingsScreenDocument } from '../../app/(app)/settings';
import type { SettingsScreenQuery } from '../gql/graphql';
import { createCaptureStore, memoryKeyValue } from '../lib/capturedPayments';
import * as DevTools from '../lib/devTools';
import { NewExpenseDocument } from '../lib/expenseDocuments';
import { FilingGroupDocument } from '../lib/filing';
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
        language: null,
      },
    } satisfies SettingsScreenQuery,
  },
};

/** A phone capturing payments made with Google Wallet, that knows one trip, under way today in Lisbon. */
async function phoneOnATrip() {
  const store = createCaptureStore(memoryKeyValue());
  await store.saveSettings({ walletCapture: true });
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

/** The API as filing a payment sees it: nothing like it added yet; records what's filed. */
const filing = (filed: { input: Record<string, unknown> | null }) => [
  {
    request: { query: FilingGroupDocument, variables: { tripId: 'trip-1' } },
    result: {
      data: {
        me: { __typename: 'User', id: 'user-1' },
        trip: {
          __typename: 'Trip',
          id: 'trip-1',
          currency: 'EUR',
          members: [{ __typename: 'TripMember', user: { __typename: 'User', id: 'user-1' } }],
          expenses: [],
          myExpenses: [],
        },
      },
    },
  },
  {
    request: {
      query: NewExpenseDocument,
      variables: (v: { input: Record<string, unknown> }) => ((filed.input = v.input), true),
    },
    result: { data: { addExpense: { __typename: 'Expense', id: 'e9' } } },
  },
];

describe('Settings · Simulate a payment (development builds)', () => {
  test('captures a made-up payment made with Google Wallet into the trip’s To review', async () => {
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

  test('with auto-confirm on, adds it straight away and says so, with Undo and Change', async () => {
    const store = await phoneOnATrip();
    await store.saveSettings({ walletCapture: true, autoConfirm: true });
    const filed = { input: null as Record<string, unknown> | null };
    await renderScreen(<SettingsScreen />, {
      mocks: [settings, ...filing(filed)],
      captureStore: store,
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'Simulate a payment' }));
    expect(await screen.findByText(/Added €23\.40 at Café Roma/)).toBeTruthy();
    expect(filed.input).toMatchObject({ personal: true, amount: '23.40', currency: 'EUR' });
    expect(await store.list('trip-1')).toEqual([]);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          title: 'Added €23.40 at Café Roma as Personal',
          categoryIdentifier: 'captured-added',
        }),
      }),
    );
  });

  test('captures nothing while Add payments from Google Wallet is off, as a real payment', async () => {
    const store = await phoneOnATrip();
    await store.saveSettings({ walletCapture: false });
    await renderScreen(<SettingsScreen />, { mocks: [settings], captureStore: store });
    await fireEvent.press(await screen.findByRole('button', { name: 'Simulate a payment' }));
    expect(
      await screen.findByText('Add payments from Google Wallet is off, so nothing was captured.'),
    ).toBeTruthy();
    expect(await store.list('trip-1')).toEqual([]);
  });

  test('says so when no trip is on today', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveSettings({ walletCapture: true });
    await renderScreen(<SettingsScreen />, { mocks: [settings], captureStore: store });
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

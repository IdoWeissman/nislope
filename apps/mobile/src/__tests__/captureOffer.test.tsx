import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useFocusEffect } from 'expo-router';
import { useEffect } from 'react';
import ExpensesScreen, { TripExpensesDocument } from '../../app/(app)/trips/[id]/expenses/index';
import type { TripExpensesQuery } from '../gql/graphql';
import { createCaptureStore, memoryKeyValue, type CaptureStore } from '../lib/capturedPayments';
import * as Wallet from '../lib/walletListener';
import { renderScreen, trip, NO_STATS } from './render';
import { act } from '@testing-library/react-native';
import { setLocale } from '../../../web/src/lib/i18n/locale';

// The native listener (modules/wallet-listener): an Android phone that can capture.
jest.mock('../lib/walletListener', () => ({
  walletCaptureSupported: jest.fn(() => true),
  isAccessGranted: jest.fn(async () => false),
  openAccessSettings: jest.fn(async () => undefined),
}));
const access = jest.mocked(Wallet.isAccessGranted);

const expenses = {
  request: { query: TripExpensesDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      me: { __typename: 'User', id: 'user-1', homeCurrency: null },
      trip: {
        __typename: 'Trip',
        id: trip.id,
        currency: 'EUR',
        budget: null,
        categories: [],
        homeRate: null,
        expenseSummary: {
          __typename: 'ExpenseSummary',
          total: '0.00',
          viewerPaid: '0.00',
          viewerBalance: '0.00',
          expenseCount: 0,
          budget: null,
          stats: NO_STATS,
        },
        expenses: [],
        myExpenses: [],
        mySpending: {
          __typename: 'MySpending',
          personal: '0.00',
          groupShare: '0.00',
          total: '0.00',
          budget: null,
          stats: NO_STATS,
        },
        balances: [],
        settlements: [],
      },
    } satisfies TripExpensesQuery,
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

const OFFER = 'Add Google Wallet payments here automatically';
/** 13:30 in Lisbon on the trip's second day. */
const DURING = Date.parse('2030-05-02T12:30:00.000Z');

async function openMine(store: CaptureStore) {
  await renderScreen(<ExpensesScreen />, { inTrip: true, mocks: [expenses], captureStore: store });
  await fireEvent.press(await screen.findByRole('tab', { name: /^Mine/ }));
  await screen.findByText('My expenses');
}

beforeEach(() => {
  jest.mocked(useFocusEffect).mockImplementation((effect) => useEffect(effect, [effect]));
  jest.mocked(Wallet.walletCaptureSupported).mockReturnValue(true);
  access.mockResolvedValue(false);
  jest.spyOn(Date, 'now').mockReturnValue(DURING);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(useFocusEffect).mockImplementation(() => undefined);
});

describe('Expenses · Mine · the offer to add Google Wallet payments', () => {
  test('shows at the top of Mine while the trip is on and capture is off', async () => {
    await openMine(createCaptureStore(memoryKeyValue()));
    expect(await screen.findByText(OFFER)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeTruthy();
  });

  test('shows on Group too, as a short strip under Your balance, pointing to Mine', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [expenses],
      captureStore: store,
    });
    const strip = await screen.findByText('Add Google Wallet payments automatically');
    expect(screen.getByText('They wait in To review on Mine. Only you see them.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeTruthy();
    // Under the balance, which Group always leads with.
    expect(
      screen.getAllByText(/^(Your balance|Add Google Wallet payments automatically)$/),
    ).toEqual([screen.getByText('Your balance'), strip]);
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() =>
      expect(screen.queryByText('Add Google Wallet payments automatically')).toBeNull(),
    );
    await fireEvent.press(screen.getByRole('tab', { name: /^Mine/ }));
    await screen.findByText('My expenses');
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  test('Turn on opens the same disclosure as Settings, whose Continue turns capture on', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await openMine(store);
    await fireEvent.press(await screen.findByRole('button', { name: 'Turn on' }));
    expect(screen.getByText(/reads only Google Wallet's payment notifications/)).toBeTruthy();
    access.mockResolvedValue(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(async () => expect((await store.settings()).walletCapture).toBe(true));
    await waitFor(() => expect(screen.queryByText(OFFER)).toBeNull());
  });

  test('Not now hides it on this phone for good', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await openMine(store);
    await fireEvent.press(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByText(OFFER)).toBeNull());
    expect((await store.settings()).offerDismissed).toBe(true);
  });

  test('is the same strip as on Group: an outline Turn on and a × for Not now', async () => {
    await openMine(createCaptureStore(memoryKeyValue()));
    expect(await screen.findByText(OFFER)).toBeTruthy();
    expect(screen.getByTestId('capture-offer-turn-on')).toBeTruthy();
    expect(screen.getByTestId('capture-offer-not-now')).toBeTruthy();
    expect(screen.queryByText('Not now')).toBeNull();
  });

  test('says access is off, not the first-time pitch, when Android no longer grants it', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveSettings({ walletCapture: true });
    await openMine(store);
    expect(await screen.findByText("Google Wallet payments aren't being added")).toBeTruthy();
    expect(screen.getByText('Notification access is off for Nislope.')).toBeTruthy();
    expect(screen.queryByText(OFFER)).toBeNull();
    // Straight to Android's access page: they already read the disclosure once.
    await fireEvent.press(screen.getByRole('button', { name: 'Allow access' }));
    expect(Wallet.openAccessSettings).toHaveBeenCalled();
    expect(screen.queryByText(/reads only Google Wallet's payment notifications/)).toBeNull();
  });

  test('speaks Hebrew when the app is in Hebrew', async () => {
    await act(() => setLocale('he'));
    try {
      const store = createCaptureStore(memoryKeyValue());
      await store.saveSettings({ walletCapture: true });
      await renderScreen(<ExpensesScreen />, {
        inTrip: true,
        mocks: [expenses],
        captureStore: store,
      });
      expect(await screen.findByText('תשלומי Google Wallet לא נוספים')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'מתן גישה' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'לא עכשיו' })).toBeTruthy();
    } finally {
      await act(() => setLocale('en'));
    }
  });

  test('says access is off on Group too', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveSettings({ walletCapture: true });
    await renderScreen(<ExpensesScreen />, {
      inTrip: true,
      mocks: [expenses],
      captureStore: store,
    });
    expect(await screen.findByText("Google Wallet payments aren't being added")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow access' })).toBeTruthy();
  });

  test('is not shown outside the trip’s dates', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-06-01T12:00:00.000Z'));
    await openMine(createCaptureStore(memoryKeyValue()));
    await waitFor(() => expect(access).toHaveBeenCalled());
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  test('is not shown where capture can’t work (iPhone, web)', async () => {
    jest.mocked(Wallet.walletCaptureSupported).mockReturnValue(false);
    await openMine(createCaptureStore(memoryKeyValue()));
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  test('once capture is on, To review links to Settings instead', async () => {
    access.mockResolvedValue(true);
    const store = createCaptureStore(memoryKeyValue());
    await store.saveSettings({ walletCapture: true });
    await store.add({
      tripId: trip.id,
      postedAt: '2030-05-02T12:30:00.000Z',
      reason: null,
      suggestion: {
        personal: true,
        amount: '23.40',
        currency: 'EUR',
        category: 'Food',
        description: 'Café Roma',
        date: '2030-05-02',
      },
    });
    await openMine(store);
    await fireEvent.press(await screen.findByRole('button', { name: 'Payment settings' }));
    expect(router.push).toHaveBeenCalledWith('/settings');
    expect(screen.queryByText(OFFER)).toBeNull();
  });
});

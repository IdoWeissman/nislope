import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { render, waitFor } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';
import { createCaptureStore, memoryKeyValue, type CaptureStore } from '../lib/capturedPayments';
import { CaptureStoreProvider } from '../lib/captureStore';
import { CONFIRM_ACTIONS } from '../lib/confirmations';
import { NewExpenseDocument } from '../lib/expenseDocuments';
import { FilingGroupDocument } from '../lib/filing';
import { useConfirmationResponses } from '../lib/notifications';

function Listening() {
  useConfirmationResponses();
  return null;
}

/** A phone with €23.40 at Café Roma waiting, and its confirmation pressed (body or a button). */
async function pressed(actionIdentifier: string, extra: Record<string, unknown> = {}) {
  const store = createCaptureStore(memoryKeyValue());
  await store.saveContext({
    homeCurrency: null,
    trips: [
      {
        id: 'trip-1',
        startDate: '2030-05-01',
        endDate: '2030-05-05',
        timeZone: 'Europe/Lisbon',
        currency: 'EUR',
        role: 'OWNER',
      },
    ],
  });
  const payment = await store.add({
    tripId: 'trip-1',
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
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
    actionIdentifier,
    notification: {
      date: 0,
      request: {
        identifier: `captured-${payment.id}`,
        trigger: null,
        content: {
          title: '€23.40 at Café Roma',
          subtitle: null,
          body: 'Personal, Shared, or Not a trip expense?',
          data: { capturedId: payment.id, tripId: 'trip-1', ...extra },
          sound: null,
          categoryIdentifier: 'captured-personalFirst',
        },
      },
    },
  } as never);
  return { store, payment };
}

async function listen(store: CaptureStore, mocks: object[] = []) {
  return await render(
    <MockedProvider mocks={mocks as never[]}>
      <CaptureStoreProvider store={store}>
        <Listening />
      </CaptureStoreProvider>
    </MockedProvider>,
  );
}

describe('the confirmation notification, answered in the app', () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  });

  test('tapping its body opens Add expense filled in from the payment, once', async () => {
    const { store, payment } = await pressed(Notifications.DEFAULT_ACTION_IDENTIFIER);
    const first = await listen(store);
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/trips/[id]/expenses/add',
        params: { id: 'trip-1', captured: payment.id },
      }),
    );
    await first.unmount();
    // The same tap reported again (signing in again remounts the listener) opens nothing more.
    await listen(store);
    await new Promise((r) => setTimeout(r, 20));
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  test('tapping a “Removed …” notice never opens Add expense for the removed payment', async () => {
    const { store } = await pressed(Notifications.DEFAULT_ACTION_IDENTIFIER, {
      removed: { tripId: 'trip-1' },
      reviewTripId: 'trip-1',
    });
    await listen(store);
    await new Promise((r) => setTimeout(r, 20));
    expect(router.push).not.toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/trips/[id]/expenses/add' }),
    );
  });

  test('a button pressed with the app open files the payment', async () => {
    const { store } = await pressed(CONFIRM_ACTIONS.personal);
    const sent = { input: null as Record<string, unknown> | null };
    await listen(store, [
      {
        // Right before filing: no expense like it was added already.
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
          variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
        },
        result: { data: { addExpense: { __typename: 'Expense', id: 'e9' } } },
      },
    ]);
    await waitFor(async () => expect(await store.list('trip-1')).toEqual([]));
    expect(sent.input).toMatchObject({ personal: true, amount: '23.40', description: 'Café Roma' });
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalled();
  });

  test('a button pressed with the app in the background is left to the background task', async () => {
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    const { store } = await pressed(CONFIRM_ACTIONS.personal);
    await listen(store);
    await new Promise((r) => setTimeout(r, 20));
    expect(await store.list('trip-1')).toHaveLength(1);
  });
});

describe('“Added … as Personal” (auto-confirm), answered in the app', () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  });

  /** The notice for €23.40 at Café Roma, filed as expense e9, pressed. */
  function pressedAdded(actionIdentifier: string) {
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
      actionIdentifier,
      notification: {
        date: 0,
        request: {
          identifier: 'captured-cap-1',
          trigger: null,
          content: {
            title: 'Added €23.40 at Café Roma as Personal',
            subtitle: null,
            body: 'Not right? Undo it, or Change it.',
            data: { capturedId: 'cap-1', tripId: 'trip-1', expenseId: 'e9' },
            sound: null,
            categoryIdentifier: 'captured-added',
          },
        },
      },
    } as never);
    return createCaptureStore(memoryKeyValue());
  }

  test.each([
    ['Change', CONFIRM_ACTIONS.change],
    ['its body', Notifications.DEFAULT_ACTION_IDENTIFIER],
  ])('%s opens the filed expense’s edit form, once', async (_name, action) => {
    const store = pressedAdded(action);
    const first = await listen(store);
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/trips/[id]/expenses/[expenseId]',
        params: { id: 'trip-1', expenseId: 'e9' },
      }),
    );
    await first.unmount();
    await listen(store);
    await new Promise((r) => setTimeout(r, 20));
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});

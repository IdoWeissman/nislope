import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import AddExpenseScreen from '../../app/(app)/trips/[id]/expenses/add';
import ExpensesScreen, { TripExpensesDocument } from '../../app/(app)/trips/[id]/expenses/index';
import { NewExpenseDocument } from '../components/ExpenseForm';
import { FileCapturedPaymentDocument } from '../lib/filing';
import type { TripExpensesQuery } from '../gql/graphql';
import {
  createCaptureStore,
  memoryKeyValue,
  type CaptureStore,
  type CapturedPayment,
} from '../lib/capturedPayments';
import { recall } from '../lib/capture';
import { renderScreen, trip, tripContext } from './render';
import * as ExpoRouter from 'expo-router';
import * as Notifications from 'expo-notifications';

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
        homeRate: null,
        expenseSummary: {
          __typename: 'ExpenseSummary',
          total: '0.00',
          viewerPaid: '0.00',
          viewerBalance: '0.00',
          expenseCount: 0,
          budget: null,
        },
        expenses: [],
        myExpenses: [],
        mySpending: {
          __typename: 'MySpending',
          personal: '0.00',
          groupShare: '0.00',
          total: '0.00',
          budget: null,
        },
        balances: [],
        settlements: [],
      },
    } satisfies TripExpensesQuery,
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

const members = [
  ...trip.members,
  {
    __typename: 'TripMember' as const,
    role: 'EDITOR' as const,
    user: { __typename: 'User' as const, id: 'user-2', name: 'Noa Levi', email: 'noa@example.com' },
  },
];
const crew = { ...tripContext, trip: { ...trip, members } };
const asViewer = { ...crew, canEdit: false, isOwner: false };

const roma: Omit<CapturedPayment, 'id'> = {
  tripId: trip.id,
  // 13:30 in Lisbon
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
};

/** A payment Wallet notified but the phone couldn't read: only its time is known. */
const unreadable: Omit<CapturedPayment, 'id'> = {
  tripId: trip.id,
  postedAt: '2030-05-02T12:30:00.000Z',
  reason: 'unreadable',
  suggestion: {
    personal: true,
    amount: '',
    currency: null,
    category: 'Other',
    description: '',
    date: '2030-05-02',
  },
};

async function storeWith(...payments: Omit<CapturedPayment, 'id'>[]) {
  const store = createCaptureStore(memoryKeyValue());
  for (const p of payments) await store.add(p);
  return store;
}

const files = (sent: { input: Record<string, unknown> | null }) => ({
  request: {
    query: FileCapturedPaymentDocument,
    variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
  },
  result: { data: { addExpense: { __typename: 'Expense' as const, id: 'e9' } } },
});

async function openMine(
  store: CaptureStore,
  opts: { context?: typeof crew; mocks?: object[] } = {},
) {
  await renderScreen(<ExpensesScreen />, {
    inTrip: true,
    context: opts.context ?? crew,
    mocks: [expenses, ...((opts.mocks ?? []) as never[])],
    captureStore: store,
  });
  await fireEvent.press(await screen.findByRole('tab', { name: /^Mine/ }));
  await screen.findByText('My expenses');
}

describe('Expenses · Mine · To review', () => {
  test('the Mine tab counts captured payments, and To review lists them above Mine', async () => {
    await openMine(await storeWith(roma));
    expect(screen.getByRole('tab', { name: 'Mine · 1' })).toBeTruthy();
    expect(screen.getByText('To review')).toBeTruthy();
    const row = screen.getByLabelText(/^Café Roma, €23\.40/);
    expect(within(row).getByText('€23.40')).toBeTruthy();
    expect(within(row).getByText(/13:30/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Shared' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Personal' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not a trip expense' })).toBeTruthy();
  });

  test('without captured payments the tab is plain Mine and there is no To review', async () => {
    await openMine(await storeWith());
    expect(screen.getByRole('tab', { name: 'Mine' })).toBeTruthy();
    expect(screen.queryByText('To review')).toBeNull();
  });

  test('Not a trip expense deletes it from the phone', async () => {
    const store = await storeWith(roma);
    await openMine(store);
    await fireEvent.press(screen.getByRole('button', { name: 'Not a trip expense' }));
    await waitFor(() => expect(screen.queryByText('To review')).toBeNull());
    expect(screen.getByRole('tab', { name: 'Mine' })).toBeTruthy();
    expect(await store.list(trip.id)).toEqual([]);
  });

  test('Shared files a shared expense paid by me, split equally between everyone', async () => {
    const store = await storeWith(roma);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)] });
    await fireEvent.press(screen.getByRole('button', { name: 'Shared' }));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toEqual({
      tripId: trip.id,
      description: 'Café Roma',
      category: 'Food',
      amount: '23.40',
      currency: 'EUR',
      spentAt: '2030-05-02T12:00:00.000Z',
      paidById: 'user-1',
      splitMethod: 'EQUAL',
      splits: [{ userId: 'user-1' }, { userId: 'user-2' }],
    });
    expect(await screen.findByText('Added Café Roma as shared.')).toBeTruthy();
    await waitFor(async () => expect(await store.list(trip.id)).toEqual([]));
  });

  test('Personal files a personal expense', async () => {
    const store = await storeWith(roma);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)] });
    await fireEvent.press(screen.getByRole('button', { name: 'Personal' }));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toEqual({
      tripId: trip.id,
      description: 'Café Roma',
      category: 'Food',
      amount: '23.40',
      currency: 'EUR',
      spentAt: '2030-05-02T12:00:00.000Z',
      personal: true,
    });
    await waitFor(async () => expect(await store.list(trip.id)).toEqual([]));
  });

  test('a failed filing keeps the payment in To review and says so', async () => {
    const store = await storeWith(roma);
    await openMine(store, {
      mocks: [
        {
          request: { query: FileCapturedPaymentDocument, variables: () => true },
          error: new Error('Network request failed'),
        },
      ],
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Personal' }));
    expect(await screen.findByText(/Couldn't add Café Roma/)).toBeTruthy();
    expect(await store.list(trip.id)).toHaveLength(1);
  });

  test("viewers' rows offer Personal and Not a trip expense only", async () => {
    await openMine(await storeWith(roma), { context: asViewer });
    expect(screen.queryByRole('button', { name: 'Shared' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Personal' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not a trip expense' })).toBeTruthy();
  });

  test('a payment in an unclear currency opens the form instead of filing in one tap', async () => {
    await openMine(
      await storeWith({
        ...roma,
        reason: 'unclearCurrency',
        suggestion: { ...roma.suggestion, currency: null },
      }),
    );
    expect(screen.queryByRole('button', { name: 'Personal' })).toBeNull();
    expect(screen.getByText(/Which currency/)).toBeTruthy();
  });

  test("a payment we couldn't read says so and opens the form to fill it in", async () => {
    const store = await storeWith(unreadable);
    const [saved] = await store.list(trip.id);
    await openMine(store);
    expect(screen.getByRole('tab', { name: 'Mine · 1' })).toBeTruthy();
    const row = screen.getByLabelText(/^A payment we couldn't read, .*13:30\. Opens Add expense$/);
    expect(within(row).getByText("A payment we couldn't read")).toBeTruthy();
    expect(within(row).getByText(/Open it to fill in the amount/)).toBeTruthy();
    expect(screen.queryByText(/Which currency/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Personal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Shared' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Not a trip expense' })).toBeTruthy();
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/trips/[id]/expenses/add',
      params: { id: trip.id, captured: saved!.id },
    });
  });

  test('tapping a row opens Add expense filled in from it', async () => {
    const store = await storeWith(roma);
    const [saved] = await store.list(trip.id);
    await openMine(store);
    await fireEvent.press(screen.getByLabelText(/^Café Roma, €23\.40/));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/trips/[id]/expenses/add',
      params: { id: trip.id, captured: saved!.id },
    });
  });
});

describe('Add expense from a captured payment', () => {
  test('starts filled in from it, and saving removes it from To review', async () => {
    const store = await storeWith(roma);
    const [saved] = await store.list(trip.id);
    jest
      .mocked(ExpoRouter.useLocalSearchParams)
      .mockReturnValue({ id: trip.id, captured: saved!.id });
    const sent = { input: null as Record<string, unknown> | null };
    await renderScreen(<AddExpenseScreen />, {
      inTrip: true,
      context: crew,
      captureStore: store,
      mocks: [
        {
          request: {
            query: NewExpenseDocument,
            variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
          },
          result: { data: { addExpense: { __typename: 'Expense' as const, id: 'e9' } } },
        },
      ],
    });
    expect(await screen.findByDisplayValue('23.40')).toBeTruthy();
    expect(screen.getByDisplayValue('Café Roma')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Personal', checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByText('Save expense'));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toMatchObject({
      description: 'Café Roma',
      category: 'Food',
      amount: '23.40',
      currency: 'EUR',
      spentAt: '2030-05-02T12:00:00.000Z',
      personal: true,
    });
    await waitFor(async () => expect(await store.list(trip.id)).toEqual([]));
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test("a payment we couldn't read starts the form empty on the day it was paid", async () => {
    const store = await storeWith(unreadable);
    const [saved] = await store.list(trip.id);
    jest
      .mocked(ExpoRouter.useLocalSearchParams)
      .mockReturnValue({ id: trip.id, captured: saved!.id });
    const sent = { input: null as Record<string, unknown> | null };
    await renderScreen(<AddExpenseScreen />, {
      inTrip: true,
      context: crew,
      captureStore: store,
      mocks: [
        {
          request: {
            query: NewExpenseDocument,
            variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
          },
          result: { data: { addExpense: { __typename: 'Expense' as const, id: 'e9' } } },
        },
      ],
    });
    const amount = await screen.findByTestId('expense-amount');
    expect(amount.props.value).toBe('');
    expect(screen.getByTestId('expense-description').props.value).toBe('');
    await fireEvent.changeText(amount, '8.00');
    await fireEvent.changeText(screen.getByTestId('expense-description'), 'Kiosk');
    await fireEvent.press(screen.getByText('Save expense'));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toMatchObject({
      description: 'Kiosk',
      amount: '8.00',
      currency: 'EUR',
      spentAt: '2030-05-02T12:00:00.000Z',
    });
    await waitFor(async () => expect(await store.list(trip.id)).toEqual([]));
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test('saving it as Shared makes Shared the last choice at that merchant', async () => {
    const store = await storeWith(roma);
    const [saved] = await store.list(trip.id);
    jest
      .mocked(ExpoRouter.useLocalSearchParams)
      .mockReturnValue({ id: trip.id, captured: saved!.id });
    const sent = { input: null as Record<string, unknown> | null };
    await renderScreen(<AddExpenseScreen />, {
      inTrip: true,
      context: crew,
      captureStore: store,
      mocks: [
        {
          request: {
            query: NewExpenseDocument,
            variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
          },
          result: { data: { addExpense: { __typename: 'Expense' as const, id: 'e9' } } },
        },
      ],
    });
    await fireEvent.press(await screen.findByRole('radio', { name: 'Shared' }));
    await fireEvent.press(screen.getByText('Save expense'));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toMatchObject({ splitMethod: 'EQUAL' });
    await waitFor(async () =>
      expect(recall(await store.memory(), trip.id, 'Café Roma')).toEqual({
        personal: false,
        category: 'Food',
      }),
    );
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith(`captured-${saved!.id}`);
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });
});

describe('To review · merchant memory', () => {
  test('a one-tap filing makes its choice the last one at that merchant', async () => {
    const store = await storeWith(roma);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)] });
    await fireEvent.press(screen.getByRole('button', { name: 'Shared' }));
    await waitFor(async () =>
      expect(recall(await store.memory(), trip.id, 'Café Roma')).toEqual({
        personal: false,
        category: 'Food',
      }),
    );
  });
});

describe('To review · the confirmation notification', () => {
  test('filing a payment from To review clears its notification', async () => {
    const store = await storeWith(roma);
    const [p] = await store.list(trip.id);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)] });
    await fireEvent.press(screen.getByRole('button', { name: 'Personal' }));
    await waitFor(() =>
      expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith(`captured-${p!.id}`),
    );
  });

  test('Not a trip expense clears its notification too', async () => {
    const store = await storeWith(roma);
    const [p] = await store.list(trip.id);
    await openMine(store);
    await fireEvent.press(screen.getByRole('button', { name: 'Not a trip expense' }));
    await waitFor(() =>
      expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith(`captured-${p!.id}`),
    );
  });
});

import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import AddExpenseScreen from '../../app/(app)/trips/[id]/expenses/add';
import ExpensesScreen, { TripExpensesDocument } from '../../app/(app)/trips/[id]/expenses/index';
import { NewExpenseDocument } from '../lib/expenseDocuments';
import {
  FiledExpenseCheckDocument,
  FilingGroupDocument,
  UndoCapturedFilingDocument,
} from '../lib/filing';
import type { TripExpensesQuery } from '../gql/graphql';
import {
  captureNotification,
  createCaptureStore,
  memoryKeyValue,
  simulatedPayment,
  type CaptureStore,
  type CapturedPayment,
} from '../lib/capturedPayments';
import { recall } from '../lib/capture';
import { renderScreen, trip, tripContext, NO_STATS } from './render';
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
    query: NewExpenseDocument,
    variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
  },
  result: { data: { addExpense: { __typename: 'Expense' as const, id: 'e9' } } },
});

/** €23.40 I added by hand on the day I paid it at Café Roma. */
const byHand = {
  __typename: 'Expense' as const,
  id: 'e7',
  description: 'Coffee',
  amount: '23.40',
  currency: 'EUR',
  tripAmount: '23.40',
  spentAt: '2030-05-02T12:00:00.000Z',
  isSettlement: false,
  paidBy: { __typename: 'User' as const, id: 'user-1', name: 'Maya Cohen' },
  viewerShare: '23.40',
};

/** What filing looks up right before it files: the group and the expenses I'm in. */
const filingCheck = (known: (typeof byHand)[] = []) => ({
  request: { query: FilingGroupDocument, variables: { tripId: trip.id } },
  result: {
    data: {
      me: { __typename: 'User' as const, id: 'user-1' },
      trip: {
        __typename: 'Trip' as const,
        id: trip.id,
        currency: 'EUR',
        members: members.map((m) => ({
          __typename: 'TripMember' as const,
          user: { __typename: 'User' as const, id: m.user.id },
        })),
        expenses: known,
        myExpenses: [],
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

afterEach(() => {
  jest.useRealTimers();
});

async function openMine(
  store: CaptureStore,
  opts: { context?: typeof crew; mocks?: object[]; known?: (typeof byHand)[] } = {},
) {
  await renderScreen(<ExpensesScreen />, {
    inTrip: true,
    context: opts.context ?? crew,
    mocks: [expenses, filingCheck(opts.known), ...((opts.mocks ?? []) as never[])],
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
    expect(screen.getByText('From Google Wallet on this phone. Only you see these.')).toBeTruthy();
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

  test('Not a trip expense hides it at once, and deletes it from the phone after its Undo', async () => {
    const store = await storeWith(roma);
    await openMine(store);
    jest.useFakeTimers();
    await fireEvent.press(screen.getByRole('button', { name: 'Not a trip expense' }));
    await waitFor(() => expect(screen.queryByText('To review')).toBeNull());
    expect(screen.getByRole('tab', { name: 'Mine' })).toBeTruthy();
    expect(screen.getByText('Removed Café Roma.')).toBeTruthy();
    expect(await store.list(trip.id)).toHaveLength(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(await store.list(trip.id)).toEqual([]);
  });

  test('Undo on “Removed …” brings it back, and nothing is deleted', async () => {
    const store = await storeWith(roma);
    await openMine(store);
    await fireEvent.press(screen.getByRole('button', { name: 'Not a trip expense' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('To review')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mine · 1' })).toBeTruthy();
    expect(await store.list(trip.id)).toHaveLength(1);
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
    expect(await screen.findByText('Added Café Roma as Shared.')).toBeTruthy();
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
          request: { query: NewExpenseDocument, variables: () => true },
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

  test('a payment in an unclear currency asks which currency before Shared or Personal', async () => {
    const store = await storeWith({
      ...roma,
      reason: 'unclearCurrency',
      suggestion: {
        ...roma.suggestion,
        amount: '12.00',
        description: 'Diner',
        currency: null,
        currencies: ['USD', 'CAD'],
      },
    });
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)] });
    expect(screen.queryByRole('button', { name: 'Personal' })).toBeNull();
    expect(screen.getByText(/Which currency/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose currency' }));
    const options = await screen.findAllByRole('radio');
    expect(options[0]).toHaveTextContent(/^USD/);
    expect(options[1]).toHaveTextContent(/^CAD/);
    await fireEvent.press(options[1]!);
    await fireEvent.press(await screen.findByRole('button', { name: 'Personal' }));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toMatchObject({ amount: '12.00', currency: 'CAD', personal: true });
  });

  test("a payment we couldn't read says so and opens the form to fill it in", async () => {
    const store = await storeWith(unreadable);
    const [saved] = await store.list(trip.id);
    await openMine(store);
    expect(screen.getByRole('tab', { name: 'Mine · 1' })).toBeTruthy();
    const row = screen.getByLabelText(/^A payment we couldn't read, .*13:30\. Opens Add expense$/);
    expect(within(row).getByText("A payment we couldn't read")).toBeTruthy();
    expect(within(row).getByText(/Fill in the amount and where you paid/)).toBeTruthy();
    expect(screen.queryByText(/Which currency/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Personal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Shared' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Not a trip expense' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Fill in' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/trips/[id]/expenses/add',
      params: { id: trip.id, captured: saved!.id },
    });
    jest.mocked(router.push).mockClear();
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

  /** Opens Add expense from a captured payment by its id, with the API taking the new expense. */
  async function openForm(store: CaptureStore, capturedId: string) {
    jest
      .mocked(ExpoRouter.useLocalSearchParams)
      .mockReturnValue({ id: trip.id, captured: capturedId });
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
    return sent;
  }

  test('shows no form while the phone reads the payment', async () => {
    const store = await storeWith(roma);
    const [saved] = await store.list(trip.id);
    await openForm({ ...store, get: () => new Promise(() => undefined) }, saved!.id);
    expect(await screen.findByText('Add expense')).toBeTruthy();
    expect(screen.queryByTestId('expense-amount')).toBeNull();
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test('says so when the phone can’t read the payment, and tries again', async () => {
    const store = await storeWith(roma);
    const [saved] = await store.list(trip.id);
    let fail = true;
    const flaky: CaptureStore = {
      ...store,
      get: (id) => (fail ? Promise.reject(new Error('disk')) : store.get(id)),
    };
    await openForm(flaky, saved!.id);
    expect(await screen.findByText("We couldn't read this payment on the phone.")).toBeTruthy();
    expect(screen.queryByTestId('expense-amount')).toBeNull();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByDisplayValue('23.40')).toBeTruthy();
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test('says a payment that no longer waits was already added or dismissed', async () => {
    const store = await storeWith(roma);
    const [saved] = await store.list(trip.id);
    await store.remove(saved!.id);
    await openForm(store, saved!.id);
    expect(
      await screen.findByText(
        'This payment was already added or dismissed, so it’s not in To review.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('expense-amount')).toBeNull();
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test('a failure after the expense is added says it was added, not that it failed', async () => {
    const store = await storeWith(roma);
    const [saved] = await store.list(trip.id);
    const sent = await openForm(
      { ...store, remove: () => Promise.reject(new Error('disk')) },
      saved!.id,
    );
    await fireEvent.press(await screen.findByText('Save expense'));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(
      await screen.findByText(
        'Expense added. It still shows in To review: choose Not a trip expense there.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Couldn't save/)).toBeNull();
    expect(router.dismissTo).toHaveBeenCalled();
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test("a payment we couldn't read starts the form with only its day: the form's usual defaults", async () => {
    const store = await storeWith(unreadable);
    const [saved] = await store.list(trip.id);
    await openForm(store, saved!.id);
    expect(await screen.findByRole('radio', { name: 'Shared', checked: true })).toBeTruthy();
    expect(screen.getByText('Food')).toBeTruthy();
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

  test('Not a trip expense clears its notification once it is deleted', async () => {
    const store = await storeWith(roma);
    const [p] = await store.list(trip.id);
    await openMine(store);
    jest.useFakeTimers();
    await fireEvent.press(screen.getByRole('button', { name: 'Not a trip expense' }));
    expect(Notifications.dismissNotificationAsync).not.toHaveBeenCalledWith(`captured-${p!.id}`);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith(`captured-${p!.id}`);
  });
});

describe('To review · a likely duplicate', () => {
  test('asks “Looks like you already added this” instead of filing', async () => {
    const store = await storeWith(roma);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)], known: [byHand] });
    await fireEvent.press(screen.getByRole('button', { name: 'Personal' }));
    expect(await screen.findByText('Looks like you already added this')).toBeTruthy();
    expect(screen.getByText('Matches “Coffee”, €23.40, paid by you, on this day.')).toBeTruthy();
    // Two equal buttons, Skip first: usually the right answer.
    expect(screen.getAllByRole('button', { name: /^(Skip Café Roma|Add anyway)$/ })).toEqual([
      screen.getByRole('button', { name: 'Skip Café Roma' }),
      screen.getByRole('button', { name: 'Add anyway' }),
    ]);
    expect(sent.input).toBeNull();
    expect(await store.list(trip.id)).toHaveLength(1);
  });

  test('Add anyway files it as chosen', async () => {
    const store = await storeWith(roma);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)], known: [byHand] });
    await fireEvent.press(screen.getByRole('button', { name: 'Shared' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Add anyway' }));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toMatchObject({ paidById: 'user-1', splitMethod: 'EQUAL' });
    await waitFor(async () => expect(await store.list(trip.id)).toEqual([]));
  });

  test('Skip hides it, then deletes it from the phone without adding anything', async () => {
    const store = await storeWith(roma);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)], known: [byHand] });
    await fireEvent.press(screen.getByRole('button', { name: 'Personal' }));
    const skip = await screen.findByRole('button', { name: 'Skip Café Roma' });
    jest.useFakeTimers();
    await fireEvent.press(skip);
    await waitFor(() => expect(screen.queryByText('To review')).toBeNull());
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(sent.input).toBeNull();
    expect(await store.list(trip.id)).toEqual([]);
  });
});

describe('To review · overlapping trips', () => {
  const porto = {
    id: 'trip-0',
    name: 'Porto weekend',
    startDate: '2030-04-28',
    endDate: '2030-05-02',
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
    role: 'OWNER' as const,
  };
  const lisbon = {
    ...porto,
    id: trip.id,
    name: trip.name,
    startDate: '2030-05-01',
    endDate: '2030-05-05',
  };

  async function capturedDuringBoth() {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext({ homeCurrency: null, trips: [lisbon, porto] });
    await captureNotification(simulatedPayment(new Date('2030-05-02T12:30:00.000Z')), store);
    return store;
  }

  test('asks which trip, without Shared or Personal yet', async () => {
    await openMine(await capturedDuringBoth());
    expect(screen.getByRole('tab', { name: 'Mine · 1' })).toBeTruthy();
    expect(screen.getByText(/Which trip/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Personal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Shared' })).toBeNull();
  });

  test('choosing another trip moves it to that trip’s To review', async () => {
    const store = await capturedDuringBoth();
    await openMine(store);
    await fireEvent.press(screen.getByRole('button', { name: 'Choose trip' }));
    await fireEvent.press(await screen.findByRole('radio', { name: /Porto weekend/ }));
    await waitFor(() => expect(screen.queryByText('To review')).toBeNull());
    expect(await store.list(trip.id)).toEqual([]);
    expect(await store.list('trip-0')).toEqual([
      expect.objectContaining({ tripId: 'trip-0', reason: null }),
    ]);
  });

  test('opening it here starts Add expense on this trip, and saving it files it here', async () => {
    const store = await capturedDuringBoth();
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
    await fireEvent.press(screen.getByText('Save expense'));
    await waitFor(() => expect(sent.input).not.toBeNull());
    expect(sent.input).toMatchObject({ tripId: trip.id, amount: '23.40', currency: 'EUR' });
    await waitFor(async () => expect(await store.list('trip-0')).toEqual([]));
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test('choosing this trip makes it ready to add in one tap', async () => {
    const store = await capturedDuringBoth();
    await openMine(store);
    await fireEvent.press(screen.getByRole('button', { name: 'Choose trip' }));
    await fireEvent.press(await screen.findByRole('radio', { name: /Lisbon with the crew/ }));
    expect(await screen.findByRole('button', { name: 'Personal' })).toBeTruthy();
    expect(await store.list('trip-0')).toEqual([]);
  });
});

describe('To review · sorting it quickly', () => {
  /** €8.00 at Bolt, where I chose Shared last time on this trip. */
  const bolt: Omit<CapturedPayment, 'id'> = {
    ...roma,
    postedAt: '2030-05-02T10:00:00.000Z',
    suggestion: {
      ...roma.suggestion,
      personal: false,
      remembered: true,
      amount: '8.00',
      category: 'Transport',
      description: 'Bolt',
    },
  };

  test('keeps Personal before Shared on every row, and marks the suggestion', async () => {
    await openMine(await storeWith(roma, bolt));
    const ids = screen
      .getAllByRole('button', { name: /^(Personal|Shared)$/ })
      .map((b) => b.props.testID);
    expect(ids).toEqual([
      'to-review-personal',
      'to-review-shared',
      'to-review-personal',
      'to-review-shared',
    ]);
    const [romaPersonal, romaShared, boltPersonal, boltShared] = screen.getAllByRole('button', {
      name: /^(Personal|Shared)$/,
    });
    // Nothing is checked: a check would read as already added. The suggestion is the hint.
    for (const b of [romaPersonal, romaShared, boltPersonal, boltShared])
      expect(b).not.toBeSelected();
    expect(screen.getAllByHintText('Suggested')).toEqual([romaPersonal, boltShared]);
  });

  test('says what it suggests, and why when it is my last choice there', async () => {
    await openMine(await storeWith(roma, bolt));
    expect(screen.getByText('Suggested: Personal')).toBeTruthy();
    expect(screen.getByText('Last time here: Shared')).toBeTruthy();
  });

  test('says “Today” for a payment made today at the destination', async () => {
    await openMine(await storeWith({ ...roma, postedAt: new Date().toISOString() }));
    expect(screen.getByText(/^Today, \d\d:\d\d$/)).toBeTruthy();
  });

  test('shows two payments, and the rest behind “Show N more”', async () => {
    const more = (n: number) => ({ ...roma, postedAt: `2030-05-02T0${n}:00:00.000Z` });
    await openMine(await storeWith(roma, bolt, more(1), more(2)));
    expect(screen.getByRole('tab', { name: 'Mine · 4' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Not a trip expense' })).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Show 2 more' }));
    expect(screen.getAllByRole('button', { name: 'Not a trip expense' })).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).toBeNull();
  });

  test('View on “Added …” opens the filed expense', async () => {
    const store = await storeWith(roma);
    const sent = { input: null as Record<string, unknown> | null };
    await openMine(store, { mocks: [files(sent)] });
    await fireEvent.press(screen.getByRole('button', { name: 'Personal' }));
    expect(await screen.findByText('Added Café Roma as Personal.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'View' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/trips/[id]/expenses/[expenseId]',
      params: { id: trip.id, expenseId: 'e9' },
    });
  });

  describe('Add all as suggested', () => {
    /** The API: each payment filed gets its own id, and is kept as filed (for Undo's check). */
    function api() {
      const added: Record<string, unknown>[] = [];
      const deleted: string[] = [];
      const kept = () =>
        added.map((input, i) => ({
          __typename: 'Expense' as const,
          id: `e${i + 1}`,
          description: input.description,
          amount: input.amount,
          currency: input.currency,
          personal: input.personal === true,
          splitMethod: 'EQUAL' as const,
          paidBy: { __typename: 'User' as const, id: 'user-1' },
          splits: (
            (input.splits as { userId: string }[] | undefined) ?? [{ userId: 'user-1' }]
          ).map((x) => ({
            __typename: 'ExpenseSplit' as const,
            user: { __typename: 'User' as const, id: x.userId },
          })),
        }));
      const mocks = [
        {
          request: {
            query: NewExpenseDocument,
            variables: (v: { input: Record<string, unknown> }) => (added.push(v.input), true),
          },
          result: () => ({
            data: { addExpense: { __typename: 'Expense' as const, id: `e${added.length}` } },
          }),
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
        {
          request: { query: FiledExpenseCheckDocument, variables: { tripId: trip.id } },
          result: () => ({
            data: {
              trip: {
                __typename: 'Trip' as const,
                id: trip.id,
                expenses: kept().filter((e) => !e.personal && !deleted.includes(e.id)),
                myExpenses: kept().filter((e) => e.personal && !deleted.includes(e.id)),
              },
            },
          }),
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
        {
          request: {
            query: UndoCapturedFilingDocument,
            variables: (v: { id: string }) => (deleted.push(v.id), true),
          },
          result: { data: { deleteExpense: true } },
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
      ];
      return { added, deleted, mocks };
    }

    test('is offered only with two or more payments ready to add', async () => {
      await openMine(await storeWith(roma));
      expect(screen.queryByRole('button', { name: 'Add all as suggested' })).toBeNull();
    });

    test('files each as its suggestion, says how many, and Undo puts them all back', async () => {
      const store = await storeWith(roma, bolt);
      const { added, deleted, mocks } = api();
      await openMine(store, { mocks });
      await fireEvent.press(screen.getByRole('button', { name: 'Add all as suggested' }));
      expect(await screen.findByText('Added 2 payments as suggested.')).toBeTruthy();
      expect(added).toEqual([
        expect.objectContaining({ description: 'Café Roma', personal: true }),
        expect.objectContaining({ description: 'Bolt', splitMethod: 'EQUAL' }),
      ]);
      await waitFor(async () => expect(await store.list(trip.id)).toEqual([]));
      await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
      expect(await screen.findByText('Put 2 payments back in To review.')).toBeTruthy();
      expect(deleted.sort()).toEqual(['e1', 'e2']);
      expect((await store.list(trip.id)).map((p) => p.suggestion.description)).toEqual([
        'Café Roma',
        'Bolt',
      ]);
    });

    test('skips a likely duplicate, which asks instead', async () => {
      const store = await storeWith(roma, bolt);
      const { added, mocks } = api();
      await openMine(store, { mocks, known: [byHand] });
      await fireEvent.press(screen.getByRole('button', { name: 'Add all as suggested' }));
      expect(await screen.findByText('Added 1 payment as suggested.')).toBeTruthy();
      expect(added).toEqual([expect.objectContaining({ description: 'Bolt' })]);
      expect(screen.getByText('Looks like you already added this')).toBeTruthy();
    });
  });
});

import { describe, expect, it } from 'vitest';
import type { CaptureContext } from './capture';
import {
  captureNotification,
  createCaptureStore,
  memoryKeyValue,
  simulatedPayment,
} from './capturedPayments';
import { fileCaptured, fileCapturedPayment, rememberFiling, type FilingClient } from './filing';

const context: CaptureContext = {
  homeCurrency: 'ILS',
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
};
const during = new Date('2030-05-02T12:30:00.000Z');

/** The API as far as filing sees it: records what was added, or fails like a dropped connection. */
function api({
  offline = false,
  expenses = [],
}: { offline?: boolean; expenses?: Record<string, unknown>[] } = {}) {
  const added: Record<string, unknown>[] = [];
  const client: FilingClient = {
    mutate: (async ({ variables }: { variables?: unknown }) => {
      if (offline) throw new Error('Network request failed');
      added.push((variables as { input: Record<string, unknown> }).input);
      return { data: { addExpense: { __typename: 'Expense', id: 'e1' } } } as never;
    }) as FilingClient['mutate'],
    query: async () => {
      if (offline) throw new Error('Network request failed');
      return {
        data: {
          me: { __typename: 'User', id: 'user-1' },
          trip: {
            __typename: 'Trip',
            id: 'trip-1',
            currency: 'EUR',
            expenses,
            myExpenses: [],
            members: [
              { __typename: 'TripMember', user: { __typename: 'User', id: 'user-1' } },
              { __typename: 'TripMember', user: { __typename: 'User', id: 'user-2' } },
            ],
          },
        },
      } as never;
    },
  };
  return { client, added };
}

async function phoneWithAPayment() {
  const store = createCaptureStore(memoryKeyValue());
  await store.saveContext(context);
  await captureNotification(simulatedPayment(during), store);
  const [payment] = await store.list('trip-1');
  return { store, payment: payment! };
}

describe('fileCapturedPayment', () => {
  it('files Personal as a personal expense and takes the payment off the phone', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client, added } = api();
    await fileCapturedPayment({ client, store }, payment, 'personal');
    expect(added).toEqual([
      {
        tripId: 'trip-1',
        description: 'Café Roma',
        category: 'Food',
        amount: '23.40',
        currency: 'EUR',
        spentAt: '2030-05-02T12:00:00.000Z',
        personal: true,
      },
    ]);
    expect(await store.list('trip-1')).toEqual([]);
  });

  it('files Shared as paid by me, split equally between all trip members it looks up', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client, added } = api();
    await fileCapturedPayment({ client, store }, payment, 'shared');
    expect(added[0]).toMatchObject({
      paidById: 'user-1',
      splitMethod: 'EQUAL',
      splits: [{ userId: 'user-1' }, { userId: 'user-2' }],
    });
    expect(added[0]).not.toHaveProperty('personal');
  });

  it('uses the group it is given instead of looking it up (To review knows the trip)', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client, added } = api();
    await fileCapturedPayment({ client, store }, payment, 'shared', {
      group: { payerId: 'user-1', memberIds: ['user-1', 'user-3'] },
    });
    expect(added[0]).toMatchObject({ splits: [{ userId: 'user-1' }, { userId: 'user-3' }] });
  });

  it('remembers the choice and category at the merchant for the next payment there', async () => {
    const { store, payment } = await phoneWithAPayment();
    await fileCapturedPayment({ client: api().client, store }, payment, 'shared');
    expect(
      await captureNotification(simulatedPayment(new Date('2030-05-03T09:00:00.000Z')), store),
    ).toMatchObject({ suggestion: { personal: false, category: 'Food' } });
  });

  it('offline, fails and keeps the payment in To review, remembering nothing', async () => {
    const { store, payment } = await phoneWithAPayment();
    await expect(
      fileCapturedPayment({ client: api({ offline: true }).client, store }, payment, 'shared'),
    ).rejects.toThrow();
    expect(await store.list('trip-1')).toEqual([payment]);
    expect(await store.memory()).toEqual({});
  });

  it('fails when the API answers without the filed expense, and keeps the payment', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client } = api();
    const silent: FilingClient = { ...client, mutate: (async () => ({ data: null })) as never };
    await expect(fileCaptured({ client: silent, store }, payment, 'personal')).rejects.toThrow();
    expect(await store.list('trip-1')).toHaveLength(1);
  });

  it('refuses a payment whose currency is not known yet', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(context);
    await captureNotification(
      { title: 'Diner', text: '$12.00', postedAt: during.toISOString() },
      store,
    );
    const [payment] = await store.list('trip-1');
    const { client, added } = api();
    await expect(fileCapturedPayment({ client, store }, payment!, 'personal')).rejects.toThrow();
    expect(added).toEqual([]);
  });
});

describe('the duplicate check before filing', () => {
  /** €23.40 I added by hand on the day I paid it. */
  const byHand = {
    __typename: 'Expense',
    id: 'e7',
    amount: '23.40',
    currency: 'EUR',
    tripAmount: '23.40',
    spentAt: '2030-05-02T12:00:00.000Z',
    isSettlement: false,
    description: 'Coffee',
    paidBy: { __typename: 'User', id: 'user-1', name: 'Maya Cohen' },
    viewerShare: '23.40',
  };

  it('tells which expense it matched, so the question can name it', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client } = api({ expenses: [byHand] });
    expect(await fileCaptured({ client, store }, payment, 'personal')).toEqual({
      outcome: 'duplicate',
      match: expect.objectContaining({ id: 'e7', description: 'Coffee', amount: '23.40' }),
    });
  });

  it('files nothing when I seem to have added it already, and keeps it in To review', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client, added } = api({ expenses: [byHand] });
    expect(await fileCapturedPayment({ client, store }, payment, 'personal')).toBe('duplicate');
    expect(added).toEqual([]);
    expect(await store.list('trip-1')).toEqual([payment]);
  });

  it('Add anyway files it without asking again', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client, added } = api({ expenses: [byHand] });
    expect(
      await fileCapturedPayment({ client, store }, payment, 'personal', { anyway: true }),
    ).toBe('filed');
    expect(added).toHaveLength(1);
    expect(await store.list('trip-1')).toEqual([]);
  });

  it('files it when nothing like it was added', async () => {
    const { store, payment } = await phoneWithAPayment();
    const { client } = api({ expenses: [{ ...byHand, amount: '9.00', tripAmount: '9.00' }] });
    expect(await fileCapturedPayment({ client, store }, payment, 'shared')).toBe('filed');
  });
});

describe('rememberFiling', () => {
  it('leaves a trip’s own category to the merchant’s keywords next time, never Other', async () => {
    const { store, payment } = await phoneWithAPayment();
    await rememberFiling(store, payment, { personal: false, category: 'Groceries' });
    expect(Object.values(await store.memory())).toEqual([
      expect.objectContaining({ personal: false, category: 'Food' }),
    ]);
  });

  it('remembers nothing for a payment it couldn’t read (no merchant to remember it by)', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(context);
    await captureNotification(
      { title: 'Kiosk', text: 'Paid with Visa •••• 4242', postedAt: during.toISOString() },
      store,
    );
    const [payment] = await store.list('trip-1');
    expect(payment!.reason).toBe('unreadable');
    await rememberFiling(store, payment!, { personal: false, category: 'Food' });
    expect(await store.memory()).toEqual({});
  });
});

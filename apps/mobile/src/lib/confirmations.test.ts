import { describe, expect, it } from 'vitest';
import type { CaptureContext } from './capture';
import {
  captureNotification,
  createCaptureStore,
  memoryKeyValue,
  simulatedPayment,
  type CaptureStore,
} from './capturedPayments';
import {
  answerConfirmation,
  answerOf,
  CONFIRM_ACTIONS,
  confirmationId,
  createConfirmer,
  type ConfirmationNotice,
  type Notifier,
} from './confirmations';
import type { FilingClient } from './filing';
import { tidyToReview, type ReviewReminder } from './toReviewExpiry';

const lisbon = {
  id: 'trip-1',
  startDate: '2030-05-01',
  endDate: '2030-05-05',
  timeZone: 'Europe/Lisbon',
  currency: 'EUR',
  role: 'OWNER' as const,
};
const during = new Date('2030-05-02T12:30:00.000Z');

/** The phone's notification shade, as far as the confirmation sees it. */
function shade() {
  const shown = new Map<string, ConfirmationNotice>();
  const notifier: Notifier = {
    post: async (n) => void shown.set(n.identifier, n),
    dismiss: async (identifier) => void shown.delete(identifier),
  };
  return { notifier, shown };
}

/** The API as filing sees it: records what was added, or fails like a dropped connection. */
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

/** A phone on the Lisbon trip that just captured €23.40 at Café Roma and asked about it. */
async function justPaid(context: Partial<CaptureContext> = {}, store?: CaptureStore) {
  const phone = store ?? createCaptureStore(memoryKeyValue());
  await phone.saveContext({ homeCurrency: 'ILS', trips: [lisbon], ...context });
  const { notifier, shown } = shade();
  await captureNotification(
    simulatedPayment(during),
    phone,
    createConfirmer({ store: phone, notifier }),
  );
  const [payment] = await phone.list('trip-1');
  return { store: phone, notifier, shown, payment: payment! };
}

/** Pressing a button (or the body) of the confirmation that is showing. */
function press(notice: ConfirmationNotice, actionIdentifier: string) {
  return { notificationId: notice.identifier, actionIdentifier, data: notice.data };
}

describe('the confirmation right after paying', () => {
  it('asks what the payment was, with my suggestion (Personal) first', async () => {
    const { shown, payment } = await justPaid();
    expect([...shown.values()]).toEqual([
      {
        identifier: confirmationId(payment.id),
        title: '€23.40 at Café Roma',
        body: 'Personal, Shared, or Not a trip expense?',
        actions: ['Personal', 'Shared', 'Not a trip expense'],
        data: { capturedId: payment.id, tripId: 'trip-1' },
      },
    ]);
  });

  it('puts Shared first when I chose Shared at that merchant on this trip before', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Food' });
    const { shown } = await justPaid({}, store);
    expect([...shown.values()][0]).toMatchObject({
      body: 'Shared, Personal, or Not a trip expense?',
      actions: ['Shared', 'Personal', 'Not a trip expense'],
    });
  });

  it('offers a viewer Personal and Not a trip expense only', async () => {
    const { shown } = await justPaid({ trips: [{ ...lisbon, role: 'VIEWER' }] });
    expect([...shown.values()][0]).toMatchObject({
      body: 'Personal, or Not a trip expense?',
      actions: ['Personal', 'Not a trip expense'],
    });
  });
});

describe('answering the confirmation', () => {
  it('Shared files a shared expense in the background and clears the notification', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api();
    const notice = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(notice, CONFIRM_ACTIONS.shared), { store, notifier, client }),
    ).toBe('filed');
    expect(added).toEqual([
      expect.objectContaining({ paidById: 'user-1', splitMethod: 'EQUAL', amount: '23.40' }),
    ]);
    expect(await store.list('trip-1')).toEqual([]);
    expect(shown.size).toBe(0);
  });

  it('Personal files a personal expense and remembers it for the merchant', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api();
    const notice = shown.get(confirmationId(payment.id))!;
    await answerConfirmation(press(notice, CONFIRM_ACTIONS.personal), { store, notifier, client });
    expect(added[0]).toMatchObject({ personal: true });
    const next = await captureNotification(simulatedPayment(during), store);
    expect(next).toMatchObject({ suggestion: { personal: true, category: 'Food' } });
  });

  it('Not a trip expense deletes the payment without sending anything', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api();
    const notice = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(notice, CONFIRM_ACTIONS.dismiss), { store, notifier, client }),
    ).toBe('dismissed');
    expect(added).toEqual([]);
    expect(await store.list('trip-1')).toEqual([]);
    expect(shown.size).toBe(0);
  });

  it('offline, keeps the payment in To review and says so in the notification', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const notice = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(notice, CONFIRM_ACTIONS.shared), {
        store,
        notifier,
        client: api({ offline: true }).client,
      }),
    ).toBe('kept');
    expect(await store.list('trip-1')).toEqual([payment]);
    expect([...shown.values()]).toEqual([
      {
        identifier: confirmationId(payment.id),
        title: 'Couldn’t add €23.40 at Café Roma',
        body: 'It’s waiting in To review on the trip’s Mine tab.',
        actions: [],
        data: { capturedId: payment.id, tripId: 'trip-1' },
      },
    ]);
  });

  it('files a payment once, however often the same press arrives', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api();
    const tap = press(shown.get(confirmationId(payment.id))!, CONFIRM_ACTIONS.shared);
    const answers = await Promise.all([
      answerConfirmation(tap, { store, notifier, client }),
      answerConfirmation(tap, { store, notifier, client }),
    ]);
    expect(answers.sort()).toEqual(['filed', 'ignored']);
    expect(added).toHaveLength(1);
  });

  it('does not retry a press that already failed when it arrives again later', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const tap = press(shown.get(confirmationId(payment.id))!, CONFIRM_ACTIONS.shared);
    await answerConfirmation(tap, { store, notifier, client: api({ offline: true }).client });
    const { client, added } = api();
    expect(await answerConfirmation(tap, { store, notifier, client })).toBe('ignored');
    expect(added).toEqual([]);
  });

  it('ignores a press for a payment that is no longer on the phone', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const notice = shown.get(confirmationId(payment.id))!;
    await store.remove(payment.id);
    const { client, added } = api();
    expect(
      await answerConfirmation(press(notice, CONFIRM_ACTIONS.personal), {
        store,
        notifier,
        client,
      }),
    ).toBe('ignored');
    expect(added).toEqual([]);
  });

  it('a viewer’s Shared (from an older notification) is never filed as shared', async () => {
    const { store, notifier, shown, payment } = await justPaid({
      trips: [{ ...lisbon, role: 'VIEWER' }],
    });
    const { client, added } = api();
    const notice = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(notice, CONFIRM_ACTIONS.shared), { store, notifier, client }),
    ).toBe('ignored');
    expect(added).toEqual([]);
    expect(await store.list('trip-1')).toHaveLength(1);
  });

  it('leaves the body tap to the app (it opens the prefilled form)', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api();
    const notice = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(notice, 'expo.modules.notifications.actions.DEFAULT'), {
        store,
        notifier,
        client,
      }),
    ).toBe('ignored');
    expect(added).toEqual([]);
    expect(await store.list('trip-1')).toHaveLength(1);
  });
});

describe('reading a press from the phone', () => {
  const content = {
    title: '€23.40 at Café Roma',
    body: 'Personal, Shared, or Not a trip expense?',
  };

  it('reads the open app’s response, whose data is an object', () => {
    expect(
      answerOf({
        actionIdentifier: CONFIRM_ACTIONS.shared,
        notification: {
          request: {
            identifier: 'captured-cap-1',
            content: { ...content, data: { capturedId: 'cap-1', tripId: 'trip-1' } },
          },
        },
      }),
    ).toEqual({
      notificationId: 'captured-cap-1',
      actionIdentifier: CONFIRM_ACTIONS.shared,
      data: { capturedId: 'cap-1', tripId: 'trip-1' },
    });
  });

  it('reads the background task’s response, whose data comes as a JSON string', () => {
    expect(
      answerOf({
        actionIdentifier: CONFIRM_ACTIONS.personal,
        notification: {
          date: 1_900_000_000_000,
          request: {
            identifier: 'captured-cap-1',
            trigger: { type: 'channel', channelId: 'payments' },
            content: { ...content, dataString: '{"capturedId":"cap-1","tripId":"trip-1"}' },
          },
        },
      }),
    ).toMatchObject({ data: { capturedId: 'cap-1', tripId: 'trip-1' } });
  });

  it('reads nothing from a received notification or a stranger', () => {
    expect(answerOf({ notification: null, dataString: '{}' })).toBeNull();
    expect(answerOf('nonsense')).toBeNull();
  });
});

describe('a payment the phone couldn’t read (reason unreadable)', () => {
  /** A Wallet payment with no amount to read: it waits in To review with only its time. */
  async function unreadablePaid() {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext({ homeCurrency: 'ILS', trips: [lisbon] });
    const { notifier, shown } = shade();
    const confirm = createConfirmer({ store, notifier });
    await captureNotification(
      { title: 'Kiosk', text: 'Paid with Visa •••• 4242', postedAt: during.toISOString() },
      store,
      confirm,
    );
    const [payment] = await store.list('trip-1');
    return { store, notifier, shown, confirm, payment: payment! };
  }
  /** A press on a confirmation about it (an older build's, or one posted by mistake). */
  const pressOn = (payment: { id: string; tripId: string }, actionIdentifier: string) => ({
    notificationId: confirmationId(payment.id),
    actionIdentifier,
    data: { capturedId: payment.id, tripId: payment.tripId },
  });

  it('gets no confirmation: no Shared or Personal, and no empty amount', async () => {
    const { shown, confirm, payment } = await unreadablePaid();
    expect(payment.reason).toBe('unreadable');
    expect(shown.size).toBe(0);
    await confirm(payment);
    expect(shown.size).toBe(0);
  });

  it('is never filed from a Shared or Personal press, and nothing says “Couldn’t add  at”', async () => {
    const { store, notifier, shown, payment } = await unreadablePaid();
    const { client, added } = api();
    for (const action of [CONFIRM_ACTIONS.shared, CONFIRM_ACTIONS.personal])
      expect(await answerConfirmation(pressOn(payment, action), { store, notifier, client })).toBe(
        'ignored',
      );
    expect(added).toEqual([]);
    expect(shown.size).toBe(0);
    expect(await store.list('trip-1')).toHaveLength(1);
  });

  it('Not a trip expense still deletes it', async () => {
    const { store, notifier, payment } = await unreadablePaid();
    const { client } = api();
    expect(
      await answerConfirmation(pressOn(payment, CONFIRM_ACTIONS.dismiss), {
        store,
        notifier,
        client,
      }),
    ).toBe('dismissed');
    expect(await store.list('trip-1')).toEqual([]);
  });
});

describe('a likely duplicate (Looks like you already added this)', () => {
  /** €23.40 I added by hand on the day I paid it. */
  const byHand = {
    __typename: 'Expense',
    id: 'e7',
    amount: '23.40',
    currency: 'EUR',
    tripAmount: '23.40',
    spentAt: '2030-05-02T12:00:00.000Z',
    isSettlement: false,
    paidBy: { __typename: 'User', id: 'user-1' },
    viewerShare: '23.40',
  };

  it('is not filed from a button: the notification asks, and the payment stays in To review', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api({ expenses: [byHand] });
    const notice = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(notice, CONFIRM_ACTIONS.shared), { store, notifier, client }),
    ).toBe('duplicate');
    expect(added).toEqual([]);
    expect(await store.list('trip-1')).toEqual([payment]);
    expect([...shown.values()]).toEqual([
      {
        identifier: confirmationId(payment.id),
        title: 'Looks like you already added this',
        body: '€23.40 at Café Roma on Thu, May 2. Skip it, or add it anyway?',
        actions: ['Skip', 'Add anyway'],
        data: { capturedId: payment.id, tripId: 'trip-1', as: 'shared' },
      },
    ]);
  });

  it('still waits in To review after the task tidies To review, and counts in the trip’s reminder', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client } = api({ expenses: [byHand] });
    await answerConfirmation(
      press(shown.get(confirmationId(payment.id))!, CONFIRM_ACTIONS.shared),
      { store, notifier, client },
    );
    // What the confirmation task runs after each answer (tidyThisPhone).
    const scheduled = new Map<string, ReviewReminder>();
    const deleted = await tidyToReview(store, {
      now: during,
      reminders: {
        scheduled: async () => [...scheduled.keys()],
        schedule: async (r) => void scheduled.set(r.tripId, r),
        cancel: async (tripId) => void scheduled.delete(tripId),
      },
    });
    expect(deleted).toEqual([]);
    expect(await store.list('trip-1')).toEqual([payment]);
    expect(shown.get(confirmationId(payment.id))?.title).toBe('Looks like you already added this');
    expect(scheduled.get('trip-1')?.body).toMatch(/^1 payment from .* is waiting in To review/);
  });

  it('Add anyway files it as the button first pressed', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api({ expenses: [byHand] });
    await answerConfirmation(
      press(shown.get(confirmationId(payment.id))!, CONFIRM_ACTIONS.shared),
      {
        store,
        notifier,
        client,
      },
    );
    const asked = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(asked, CONFIRM_ACTIONS.addAnyway), {
        store,
        notifier,
        client,
      }),
    ).toBe('filed');
    expect(added).toEqual([expect.objectContaining({ splitMethod: 'EQUAL', amount: '23.40' })]);
    expect(await store.list('trip-1')).toEqual([]);
    expect(shown.size).toBe(0);
  });

  it('Skip deletes the captured payment and sends nothing', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api({ expenses: [byHand] });
    await answerConfirmation(
      press(shown.get(confirmationId(payment.id))!, CONFIRM_ACTIONS.personal),
      { store, notifier, client },
    );
    const asked = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(asked, CONFIRM_ACTIONS.skip), { store, notifier, client }),
    ).toBe('dismissed');
    expect(added).toEqual([]);
    expect(await store.list('trip-1')).toEqual([]);
    expect(shown.size).toBe(0);
  });
});

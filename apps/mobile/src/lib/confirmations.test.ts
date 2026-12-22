import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '../../../web/src/lib/i18n/locale';
import { rememberChoice, type CaptureContext } from './capture';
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
import { FiledExpenseCheckDocument, type FilingClient } from './filing';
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

/** The expense the API keeps for what was added (id e1), as the trip's lists return it. */
function savedExpense(input: Record<string, unknown>, changes: Record<string, unknown>) {
  const personal = input.personal === true;
  const splits = (input.splits as { userId: string }[] | undefined) ?? [{ userId: 'user-1' }];
  return {
    __typename: 'Expense',
    id: 'e1',
    description: input.description,
    amount: input.amount,
    currency: input.currency,
    personal,
    splitMethod: personal ? 'EQUAL' : input.splitMethod,
    paidBy: { __typename: 'User', id: personal ? 'user-1' : input.paidById },
    splits: splits.map((s) => ({
      __typename: 'ExpenseSplit',
      user: { __typename: 'User', id: s.userId },
    })),
    ...changes,
  };
}

/** The API as filing sees it: records what was added, or fails like a dropped connection. */
function api({
  offline = false,
  expenses = [],
  gone = false,
  changed = {},
}: {
  offline?: boolean;
  expenses?: Record<string, unknown>[];
  /** The filed expense was deleted since: deleting it again is refused, as the API does. */
  gone?: boolean;
  /** What someone changed in the filed expense since (Change, or the web). */
  changed?: Record<string, unknown>;
} = {}) {
  const added: Record<string, unknown>[] = [];
  const deleted: string[] = [];
  const client: FilingClient = {
    mutate: (async ({ variables }: { variables?: unknown }) => {
      if (offline) throw new Error('Network request failed');
      const { id } = variables as { id?: string };
      if (id) {
        if (gone) throw new Error('Expense not found');
        deleted.push(id);
        return { data: { deleteExpense: true } } as never;
      }
      added.push((variables as { input: Record<string, unknown> }).input);
      return { data: { addExpense: { __typename: 'Expense', id: 'e1' } } } as never;
    }) as FilingClient['mutate'],
    query: (async ({ query }: { query: unknown }) => {
      if (offline) throw new Error('Network request failed');
      if (query === FiledExpenseCheckDocument) {
        const filed = gone || !added[0] ? [] : [savedExpense(added[0], changed)];
        return {
          data: {
            trip: {
              __typename: 'Trip',
              id: 'trip-1',
              expenses: filed.filter((e) => !e.personal),
              myExpenses: filed.filter((e) => e.personal),
            },
          },
        } as never;
      }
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
    }) as FilingClient['query'],
  };
  return { client, added, deleted };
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

  it('keeps Personal first, and says when Shared was my last choice at that merchant', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Food' });
    const { shown } = await justPaid({}, store);
    expect([...shown.values()][0]).toMatchObject({
      body: 'Last time here: Shared. Personal, Shared, or Not a trip expense?',
      actions: ['Personal', 'Shared', 'Not a trip expense'],
    });
  });

  it('offers a viewer Personal and Not a trip expense only', async () => {
    const { shown } = await justPaid({ trips: [{ ...lisbon, role: 'VIEWER' }] });
    expect([...shown.values()][0]).toMatchObject({
      body: 'Personal, or Not a trip expense?',
      actions: ['Personal', 'Not a trip expense'],
    });
  });
  describe('in Hebrew', () => {
    afterEach(() => setLocale('en'));

    it('asks in the app’s language, with Hebrew buttons', async () => {
      setLocale('he');
      const store = createCaptureStore(memoryKeyValue());
      await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Food' });
      const { shown } = await justPaid({}, store);
      expect([...shown.values()][0]).toMatchObject({
        // The amount the Hebrew way (symbol after it), kept left to right inside the sentence.
        title: expect.stringMatching(/^\u206623\.40\s€\u2069 ב-Café Roma$/),
        body: 'בפעם הקודמת כאן: משותפת. אישית, משותפת או לא הוצאה של הטיול?',
        actions: ['אישית', 'משותפת', 'לא הוצאה של הטיול'],
      });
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

  it('Not a trip expense removes the payment without sending anything, with Undo', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api();
    const notice = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(notice, CONFIRM_ACTIONS.dismiss), { store, notifier, client }),
    ).toBe('dismissed');
    expect(added).toEqual([]);
    expect(await store.list('trip-1')).toEqual([]);
    expect([...shown.values()]).toEqual([
      expect.objectContaining({
        identifier: confirmationId(payment.id),
        title: 'Removed €23.40 at Café Roma',
        body: 'Not a trip expense. Undo puts it back in To review.',
        actions: ['Undo'],
        quiet: true,
        // Its body opens the trip's Mine tab, as To review's reminders do.
        data: expect.objectContaining({ reviewTripId: 'trip-1' }),
      }),
    ]);
  });

  it('Undo on “Removed …” puts the payment back in To review and asks again', async () => {
    const { store, notifier, shown, payment } = await justPaid();
    const { client, added } = api();
    const notice = shown.get(confirmationId(payment.id))!;
    await answerConfirmation(press(notice, CONFIRM_ACTIONS.dismiss), { store, notifier, client });
    const removed = shown.get(confirmationId(payment.id))!;
    expect(
      await answerConfirmation(press(removed, CONFIRM_ACTIONS.restore), {
        store,
        notifier,
        client,
      }),
    ).toBe('undone');
    expect(added).toEqual([]);
    const [back] = await store.list('trip-1');
    expect(back).toMatchObject({ suggestion: { description: 'Café Roma', amount: '23.40' } });
    expect([...shown.values()]).toEqual([
      expect.objectContaining({
        identifier: confirmationId(back!.id),
        title: '€23.40 at Café Roma',
        actions: ['Personal', 'Shared', 'Not a trip expense'],
        // Asked again quietly: the person just acted, so the phone doesn't buzz again.
        quiet: true,
      }),
    ]);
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
  /** A captured payment with no amount to read: it waits in To review with only its time. */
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
    expect([...shown.values()].map((n) => n.actions)).toEqual([['Undo']]);
  });
});

describe('auto-confirm (Add payments without asking)', () => {
  /** A phone with capture and auto-confirm on that just captured €23.40 at Café Roma. */
  async function autoPaid({
    autoConfirm = true,
    walletCapture = true,
    context = {},
    online = api(),
    store = createCaptureStore(memoryKeyValue()),
  }: {
    autoConfirm?: boolean;
    walletCapture?: boolean;
    context?: Partial<CaptureContext>;
    online?: ReturnType<typeof api>;
    store?: CaptureStore;
  } = {}) {
    await store.saveContext({ homeCurrency: 'ILS', trips: [lisbon], ...context });
    await store.saveSettings({ walletCapture, autoConfirm });
    const { notifier, shown } = shade();
    const placed = await captureNotification(
      simulatedPayment(during),
      store,
      createConfirmer({ store, notifier, client: async () => online.client }),
    );
    return { store, notifier, shown, placed, ...online };
  }
  const onlyNotice = (shown: Map<string, ConfirmationNotice>) => {
    expect(shown.size).toBe(1);
    return [...shown.values()][0]!;
  };

  it('files the payment as the suggestion straight away and says so, with Undo and Change', async () => {
    const { store, shown, added, placed } = await autoPaid();
    expect(placed).toMatchObject({ kind: 'autoFile', filed: true });
    expect(added).toEqual([
      expect.objectContaining({ personal: true, amount: '23.40', currency: 'EUR' }),
    ]);
    expect(await store.list('trip-1')).toEqual([]);
    expect(onlyNotice(shown)).toMatchObject({
      title: 'Added €23.40 at Café Roma as Personal',
      body: 'Not right? Undo it, or Change it.',
      actions: ['Undo', 'Change'],
      data: { tripId: 'trip-1', expenseId: 'e1' },
    });
  });

  it('files as Shared, split with everyone, after I chose Shared at that merchant', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Food' });
    const { shown, added } = await autoPaid({ store });
    expect(added[0]).toMatchObject({ paidById: 'user-1', splitMethod: 'EQUAL' });
    expect(onlyNotice(shown).title).toBe('Added €23.40 at Café Roma as Shared');
  });

  it('files a viewer’s payment as Personal', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Food' });
    const { shown, added } = await autoPaid({
      store,
      context: { trips: [{ ...lisbon, role: 'VIEWER' }] },
    });
    expect(added[0]).toMatchObject({ personal: true });
    expect(onlyNotice(shown).title).toBe('Added €23.40 at Café Roma as Personal');
  });

  it('asks about a likely duplicate instead, and keeps it in To review', async () => {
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
    const { store, shown, added } = await autoPaid({ online: api({ expenses: [byHand] }) });
    expect(added).toEqual([]);
    const [payment] = await store.list('trip-1');
    expect(payment).toBeDefined();
    expect(onlyNotice(shown)).toMatchObject({
      title: 'Looks like you already added this',
      actions: ['Skip', 'Add anyway'],
      data: { capturedId: payment!.id, as: 'personal' },
    });
  });

  it('offline, keeps it in To review and says it couldn’t add it', async () => {
    const { store, shown, placed } = await autoPaid({ online: api({ offline: true }) });
    expect(placed).not.toHaveProperty('filed');
    expect(await store.list('trip-1')).toHaveLength(1);
    expect(onlyNotice(shown)).toMatchObject({
      title: 'Couldn’t add €23.40 at Café Roma',
      body: 'It’s waiting in To review on the trip’s Mine tab.',
      actions: [],
    });
  });

  it('leaves an unclear currency in To review unfiled, with only the quiet notice', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext({ homeCurrency: 'ILS', trips: [lisbon] });
    await store.saveSettings({ walletCapture: true, autoConfirm: true });
    const { notifier, shown } = shade();
    const { client, added } = api();
    await captureNotification(
      { title: 'Diner', text: '$12.00', postedAt: during.toISOString() },
      store,
      createConfirmer({ store, notifier, client }),
    );
    expect(added).toEqual([]);
    expect([...shown.values()]).toMatchObject([{ body: 'Choose the currency in To review.' }]);
    expect(await store.list('trip-1')).toMatchObject([{ reason: 'unclearCurrency' }]);
  });

  it('asks as usual while it is off, or while Google Wallet capture is off', async () => {
    for (const settings of [{ autoConfirm: false }, { autoConfirm: true, walletCapture: false }]) {
      const { shown, added } = await autoPaid(settings);
      expect(added).toEqual([]);
      expect(onlyNotice(shown).actions).toEqual(['Personal', 'Shared', 'Not a trip expense']);
    }
  });

  describe('Undo', () => {
    it('deletes the filed expense and puts the payment back in To review, once', async () => {
      const { store, notifier, shown, client, deleted } = await autoPaid();
      const added = onlyNotice(shown);
      const undo = press(added, CONFIRM_ACTIONS.undo);
      expect(await answerConfirmation(undo, { store, notifier, client })).toBe('undone');
      expect(deleted).toEqual(['e1']);
      expect(await store.list('trip-1')).toMatchObject([
        {
          tripId: 'trip-1',
          reason: null,
          postedAt: during.toISOString(),
          suggestion: { amount: '23.40', currency: 'EUR', description: 'Café Roma' },
        },
      ]);
      expect(shown.size).toBe(0);
      expect(await answerConfirmation(undo, { store, notifier, client })).toBe('ignored');
      expect(deleted).toEqual(['e1']);
      expect(await store.list('trip-1')).toHaveLength(1);
    });

    it('leaves merchant memory alone', async () => {
      const store = createCaptureStore(memoryKeyValue());
      await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Food' });
      const { notifier, shown, client } = await autoPaid({ store });
      await answerConfirmation(press(onlyNotice(shown), CONFIRM_ACTIONS.undo), {
        store,
        notifier,
        client,
      });
      expect(await store.memory()).toEqual(
        rememberChoice({}, 'trip-1', 'Café Roma', { personal: false, category: 'Food' }),
      );
    });

    it('leaves an expense that was changed since alone, and says so', async () => {
      const store = createCaptureStore(memoryKeyValue());
      await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Food' });
      for (const changed of [
        { description: 'Café Roma, coffee for two' },
        { amount: '25.40' },
        { currency: 'USD' },
        { personal: true },
        // Noa was taken out of the split.
        { splits: [{ __typename: 'ExpenseSplit', user: { __typename: 'User', id: 'user-1' } }] },
      ]) {
        const online = api({ changed });
        const { notifier, shown, deleted } = await autoPaid({ store, online });
        const added = onlyNotice(shown);
        expect(added.title).toBe('Added €23.40 at Café Roma as Shared');
        expect(
          await answerConfirmation(press(added, CONFIRM_ACTIONS.undo), {
            store,
            notifier,
            client: online.client,
          }),
        ).toBe('kept');
        expect(deleted).toEqual([]);
        expect(await store.list('trip-1')).toEqual([]);
        expect(onlyNotice(shown)).toMatchObject({
          identifier: added.identifier,
          title: 'Didn’t undo €23.40 at Café Roma',
          body: 'It was changed, so it wasn’t undone. Check the trip’s Mine tab.',
          actions: [],
        });
      }
    });

    it('says so, and puts nothing back, when the expense is gone or the phone is offline', async () => {
      for (const failing of [api({ gone: true }), api({ offline: true })]) {
        const { store, notifier, shown } = await autoPaid();
        const added = onlyNotice(shown);
        expect(
          await answerConfirmation(press(added, CONFIRM_ACTIONS.undo), {
            store,
            notifier,
            client: failing.client,
          }),
        ).toBe('kept');
        expect(await store.list('trip-1')).toEqual([]);
        expect(onlyNotice(shown)).toMatchObject({
          identifier: added.identifier,
          title: 'Couldn’t undo €23.40 at Café Roma',
          body: 'It may have been deleted already, or there’s no connection. Check the trip’s Mine tab.',
          actions: [],
        });
      }
    });
  });

  it('leaves Change to the app (it opens the filed expense)', async () => {
    const { store, notifier, shown, client, deleted } = await autoPaid();
    expect(
      await answerConfirmation(press(onlyNotice(shown), CONFIRM_ACTIONS.change), {
        store,
        notifier,
        client,
      }),
    ).toBe('ignored');
    expect(deleted).toEqual([]);
  });
});

describe('a payment that waits for a choice', () => {
  it('gets a quiet notice to choose the currency in To review, with no buttons', async () => {
    const phone = createCaptureStore(memoryKeyValue());
    await phone.saveContext({ homeCurrency: null, trips: [lisbon] });
    const { notifier, shown } = shade();
    await captureNotification(
      { title: 'Diner', text: '$12.00 with Visa •••• 4242', postedAt: during.toISOString() },
      phone,
      createConfirmer({ store: phone, notifier }),
    );
    const [payment] = await phone.list('trip-1');
    expect([...shown.values()]).toEqual([
      {
        identifier: confirmationId(payment!.id),
        title: '12.00 at Diner',
        body: 'Choose the currency in To review.',
        actions: [],
        quiet: true,
        data: { reviewTripId: 'trip-1' },
      },
    ]);
  });

  it('gets a quiet notice to choose the trip when my trips overlap that day', async () => {
    const phone = createCaptureStore(memoryKeyValue());
    const porto = { ...lisbon, id: 'trip-0', startDate: '2030-04-28', endDate: '2030-05-02' };
    await phone.saveContext({ homeCurrency: null, trips: [lisbon, porto] });
    const { notifier, shown } = shade();
    await captureNotification(
      simulatedPayment(during),
      phone,
      createConfirmer({ store: phone, notifier }),
    );
    expect([...shown.values()]).toEqual([
      expect.objectContaining({
        title: '€23.40 at Café Roma',
        body: 'Choose the trip in To review.',
        actions: [],
        quiet: true,
        data: { reviewTripId: 'trip-0' },
      }),
    ]);
  });
});

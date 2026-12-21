import { describe, expect, it } from 'vitest';
import type { CaptureContext } from './capture';
import {
  captureNotification,
  chooseCurrency,
  chooseTrip,
  createCaptureStore,
  memoryKeyValue,
  simulatedPayment,
  type CapturedPayment,
} from './capturedPayments';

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

describe('captured payments on the phone', () => {
  it('captures a payment made during a trip into its To review, and keeps it', async () => {
    const kv = memoryKeyValue();
    const store = createCaptureStore(kv);
    await store.saveContext(context);
    const placed = await captureNotification(simulatedPayment(during), store);
    expect(placed.kind).toBe('confirm');

    // A new store over the same storage (the app was closed and opened again) still has it.
    const later = createCaptureStore(kv);
    const waiting = await later.list('trip-1');
    expect(waiting).toEqual([
      {
        id: expect.any(String),
        tripId: 'trip-1',
        postedAt: during.toISOString(),
        reason: null,
        suggestion: {
          personal: true,
          amount: '23.40',
          currency: 'EUR',
          category: 'Food',
          description: 'Café Roma',
          date: '2030-05-02',
        },
      },
    ]);
    expect(await later.list('trip-2')).toEqual([]);
  });

  it('captures nothing without a trip on that day, or before the trips are known', async () => {
    const store = createCaptureStore(memoryKeyValue());
    expect(await captureNotification(simulatedPayment(during), store)).toEqual({ kind: 'ignore' });
    await store.saveContext(context);
    const after = simulatedPayment(new Date('2030-05-09T12:00:00.000Z'));
    expect(await captureNotification(after, store)).toEqual({ kind: 'ignore' });
    expect(await store.list('trip-1')).toEqual([]);
  });

  it('lists the newest first, removes one, and tells listeners', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(context);
    let heard = 0;
    const stop = store.subscribe(() => heard++);
    await captureNotification(simulatedPayment(during), store);
    await captureNotification(simulatedPayment(new Date('2030-05-03T09:00:00.000Z')), store);
    const [newest, oldest] = await store.list('trip-1');
    expect(newest!.suggestion.date).toBe('2030-05-03');
    expect(oldest!.suggestion.date).toBe('2030-05-02');
    await store.remove(newest!.id);
    expect((await store.list('trip-1')).map((p) => p.id)).toEqual([oldest!.id]);
    expect(heard).toBe(3);
    stop();
  });

  it('forgets everything on sign-out', async () => {
    const kv = memoryKeyValue();
    const store = createCaptureStore(kv);
    await store.saveContext(context);
    await captureNotification(simulatedPayment(during), store);
    await store.clear();
    const later = createCaptureStore(kv);
    expect(await later.list('trip-1')).toEqual([]);
    expect(await later.context()).toBeNull();
  });

  it('wipes every kind of thing it keeps on sign-out: settings, memory and answered presses too', async () => {
    const kv = memoryKeyValue();
    const store = createCaptureStore(kv);
    await store.saveContext(context);
    await store.saveSettings({ walletCapture: true, autoConfirm: true });
    await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Activities' });
    expect(await store.claim('n1:captured-personal')).toBe(true);
    await store.clear();
    const later = createCaptureStore(kv);
    expect(await later.settings()).toEqual({
      walletCapture: false,
      autoConfirm: false,
      offerDismissed: false,
    });
    expect(await later.memory()).toEqual({});
    expect(await later.claim('n1:captured-personal')).toBe(true);
  });

  it('remembers my last choice at a merchant and suggests it next time, even after a restart', async () => {
    const kv = memoryKeyValue();
    const store = createCaptureStore(kv);
    await store.saveContext(context);
    await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Activities' });
    const later = createCaptureStore(kv);
    expect(await captureNotification(simulatedPayment(during), later)).toMatchObject({
      kind: 'confirm',
      suggestion: { personal: false, category: 'Activities' },
    });
  });

  it('forgets merchant memory on sign-out too', async () => {
    const kv = memoryKeyValue();
    const store = createCaptureStore(kv);
    await store.saveContext(context);
    await store.remember('trip-1', 'Café Roma', { personal: false, category: 'Activities' });
    await store.clear();
    await store.saveContext(context);
    expect(await captureNotification(simulatedPayment(during), store)).toMatchObject({
      suggestion: { personal: true, category: 'Food' },
    });
  });

  it('hands each payment it captures to the confirmer, one waiting for a currency too', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(context);
    const confirmed: CapturedPayment[] = [];
    await captureNotification(simulatedPayment(during), store, async (p) => {
      confirmed.push(p);
    });
    expect(confirmed).toEqual(await store.list('trip-1'));
    // A payment that can't be filed in one tap ("$" could be many dollars) waits in To review; the
    // confirmer only points there (a quiet notice to choose the currency).
    await captureNotification(
      { title: 'Diner', text: '$12.00', postedAt: during.toISOString() },
      store,
      async (p) => void confirmed.push(p),
    );
    expect(confirmed).toHaveLength(2);
    expect(confirmed[1]).toMatchObject({ reason: 'unclearCurrency' });
    expect(await store.list('trip-1')).toHaveLength(2);
  });

  it('keeps the payment in To review when the confirmation cannot be shown', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(context);
    const placed = await captureNotification(simulatedPayment(during), store, async () => {
      throw new Error('notifications are off');
    });
    expect(placed.kind).toBe('confirm');
    expect(await store.list('trip-1')).toHaveLength(1);
  });
});

describe('asking instead of guessing', () => {
  const porto = {
    id: 'trip-0',
    name: 'Porto',
    startDate: '2030-04-28',
    endDate: '2030-05-02',
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
    role: 'OWNER' as const,
  };
  const overlapping: CaptureContext = { ...context, trips: [...context.trips, porto] };

  it('keeps a payment from overlapping trips once, in To review on each of them', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(overlapping);
    let confirmed = 0;
    const placed = await captureNotification(simulatedPayment(during), store, async () => {
      confirmed++;
    });
    expect(placed).toEqual({ kind: 'askTrip', tripIds: ['trip-0', 'trip-1'] });
    // Handed once, for the quiet "Choose the trip in To review." notice.
    expect(confirmed).toBe(1);
    const [onPorto] = await store.list('trip-0');
    expect(onPorto).toMatchObject({
      reason: 'overlappingTrips',
      tripIds: ['trip-0', 'trip-1'],
      suggestion: { amount: '23.40', currency: 'EUR', description: 'Café Roma' },
    });
    expect(await store.list('trip-1')).toEqual([onPorto]);
  });

  it('moves it to the trip I choose, where it can be filed in one tap', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(overlapping);
    await captureNotification(simulatedPayment(during), store);
    const [payment] = await store.list('trip-0');
    const moved = await chooseTrip(store, payment!.id, 'trip-1');
    expect(moved).toMatchObject({ id: payment!.id, tripId: 'trip-1', reason: null });
    expect(moved?.tripIds).toBeUndefined();
    expect(await store.list('trip-0')).toEqual([]);
    expect(await store.list('trip-1')).toEqual([moved]);
  });

  it('asks for the currency of an unclear symbol, then the payment can be filed', async () => {
    const store = createCaptureStore(memoryKeyValue());
    await store.saveContext(context);
    await captureNotification(
      { title: 'Diner', text: '$12.00 with Visa •••• 4242', postedAt: during.toISOString() },
      store,
    );
    const [payment] = await store.list('trip-1');
    expect(payment).toMatchObject({ reason: 'unclearCurrency', suggestion: { currency: null } });
    expect(payment!.suggestion.currencies).toContain('USD');
    const chosen = await chooseCurrency(store, payment!.id, 'USD');
    expect(chosen).toMatchObject({
      reason: null,
      suggestion: { currency: 'USD', amount: '12.00' },
    });
    expect(chosen?.suggestion.currencies).toBeUndefined();
    expect(await store.list('trip-1')).toEqual([chosen]);
  });
});

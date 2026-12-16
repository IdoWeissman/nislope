import { describe, expect, it } from 'vitest';
import type { CaptureContext } from './capture';
import {
  captureNotification,
  createCaptureStore,
  memoryKeyValue,
  simulatedPayment,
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
});

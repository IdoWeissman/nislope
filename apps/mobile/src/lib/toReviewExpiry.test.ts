import { describe, expect, it } from 'vitest';
import type { CaptureTrip } from './capture';
import { createCaptureStore, memoryKeyValue } from './capturedPayments';
import {
  reviewExpiry,
  reviewTripOf,
  tidyToReview,
  type ReminderScheduler,
  type ReviewReminder,
} from './toReviewExpiry';

describe('reviewExpiry', () => {
  it('reminds at the end of the trip’s last day in its own time zone, and deletes 7 days later', () => {
    // Lisbon is on summer time (UTC+1) in May: its midnight is 23:00 UTC the evening before.
    expect(reviewExpiry({ endDate: '2030-05-05', timeZone: 'Europe/Lisbon' })).toEqual({
      remindAt: new Date('2030-05-05T23:00:00.000Z'),
      deleteAt: new Date('2030-05-12T23:00:00.000Z'),
    });
  });

  it('counts the 7 days on the trip’s calendar, across a clock change', () => {
    // New York leaves summer time on 3 Nov 2030: the end is 04:00 UTC, a week later 05:00 UTC.
    expect(reviewExpiry({ endDate: '2030-10-31', timeZone: 'America/New_York' })).toEqual({
      remindAt: new Date('2030-11-01T04:00:00.000Z'),
      deleteAt: new Date('2030-11-08T05:00:00.000Z'),
    });
  });

  it('reads the day in a zone ahead of UTC', () => {
    expect(reviewExpiry({ endDate: '2030-01-10', timeZone: 'Asia/Tokyo' }).remindAt).toEqual(
      new Date('2030-01-10T15:00:00.000Z'),
    );
  });

  it('uses UTC for a time zone the phone doesn’t know', () => {
    expect(reviewExpiry({ endDate: '2030-05-05', timeZone: 'Mars/Olympus' })).toEqual({
      remindAt: new Date('2030-05-06T00:00:00.000Z'),
      deleteAt: new Date('2030-05-13T00:00:00.000Z'),
    });
  });
});

const trip = (id: string, endDate: string, name = 'Lisbon'): CaptureTrip => ({
  id,
  name,
  startDate: '2030-05-01',
  endDate,
  timeZone: 'Europe/Lisbon',
  currency: 'EUR',
  role: 'OWNER',
});

async function storeWith(trips: CaptureTrip[], payments: Record<string, number>) {
  const store = createCaptureStore(memoryKeyValue());
  await store.saveContext({ homeCurrency: null, trips });
  for (const [tripId, count] of Object.entries(payments))
    for (let i = 0; i < count; i++)
      await store.add({
        tripId,
        postedAt: `2030-05-02T12:0${i}:00.000Z`,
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
  return store;
}

describe('tidyToReview: deleting captured payments 7 days after the trip', () => {
  it('quietly deletes a trip’s captured payments once 7 days have passed since it ended', async () => {
    const store = await storeWith([trip('old', '2030-05-05'), trip('recent', '2030-05-10')], {
      old: 2,
      recent: 1,
    });
    const deleted = await tidyToReview(store, { now: new Date('2030-05-13T00:00:00.000Z') });
    expect(deleted).toHaveLength(2);
    expect(await store.list('old')).toEqual([]);
    expect(await store.list('recent')).toHaveLength(1);
  });

  it('keeps them until the 7th day after the trip is over', async () => {
    const store = await storeWith([trip('old', '2030-05-05')], { old: 1 });
    await tidyToReview(store, { now: new Date('2030-05-12T22:59:00.000Z') });
    expect(await store.list('old')).toHaveLength(1);
  });

  it('does nothing before the trips context is first loaded', async () => {
    const store = createCaptureStore(memoryKeyValue());
    expect(await tidyToReview(store, { now: new Date('2031-01-01T00:00:00.000Z') })).toEqual([]);
  });
});

/** The phone's scheduled notifications, as a map from trip to its reminder. */
function fakeScheduler() {
  const reminders = new Map<string, ReviewReminder>();
  const scheduler: ReminderScheduler = {
    scheduled: async () => [...reminders.keys()],
    schedule: async (reminder) => void reminders.set(reminder.tripId, reminder),
    cancel: async (tripId) => void reminders.delete(tripId),
  };
  return { scheduler, reminders };
}

const during = new Date('2030-05-03T10:00:00.000Z');

describe('tidyToReview: the reminder when the trip ends', () => {
  it('schedules one reminder at the trip’s end while To review has payments', async () => {
    const store = await storeWith([trip('t1', '2030-05-05')], { t1: 2 });
    const { scheduler, reminders } = fakeScheduler();
    await tidyToReview(store, { now: during, reminders: scheduler });
    expect([...reminders.values()]).toEqual([
      {
        tripId: 't1',
        at: new Date('2030-05-05T23:00:00.000Z'),
        title: 'Payments to review',
        body: '2 payments from Lisbon are waiting in To review. They’re deleted from this phone 7 days after the trip.',
        data: { reviewTripId: 't1' },
      },
    ]);
  });

  it('says one payment in the singular, and “your trip” when the trip’s name isn’t known', async () => {
    const store = await storeWith([{ ...trip('t1', '2030-05-05'), name: undefined }], { t1: 1 });
    const { scheduler, reminders } = fakeScheduler();
    await tidyToReview(store, { now: during, reminders: scheduler });
    expect(reminders.get('t1')?.body).toBe(
      '1 payment from your trip is waiting in To review. It’s deleted from this phone 7 days after the trip.',
    );
  });

  it('schedules none for a trip with nothing in To review, and cancels it once To review empties', async () => {
    const store = await storeWith([trip('t1', '2030-05-05'), trip('t2', '2030-05-05')], { t1: 1 });
    const { scheduler, reminders } = fakeScheduler();
    await tidyToReview(store, { now: during, reminders: scheduler });
    expect([...reminders.keys()]).toEqual(['t1']);

    await store.remove((await store.list('t1'))[0]!.id);
    await tidyToReview(store, { now: during, reminders: scheduler });
    expect(reminders.size).toBe(0);
  });

  it('moves the reminder when the trip’s dates change, and drops it for a trip that’s gone', async () => {
    const store = await storeWith([trip('t1', '2030-05-05'), trip('t2', '2030-05-06')], {
      t1: 1,
      t2: 1,
    });
    const { scheduler, reminders } = fakeScheduler();
    await tidyToReview(store, { now: during, reminders: scheduler });
    await store.saveContext({ homeCurrency: null, trips: [trip('t1', '2030-05-08')] });
    await tidyToReview(store, { now: during, reminders: scheduler });
    expect([...reminders.values()].map((r) => [r.tripId, r.at])).toEqual([
      ['t1', new Date('2030-05-08T23:00:00.000Z')],
    ]);
  });

  it('never reminds twice: once the trip has ended, nothing is scheduled again', async () => {
    const store = await storeWith([trip('t1', '2030-05-05')], { t1: 1 });
    const { scheduler, reminders } = fakeScheduler();
    await tidyToReview(store, { now: during, reminders: scheduler });
    reminders.clear(); // the phone showed it
    await tidyToReview(store, { now: new Date('2030-05-06T09:00:00.000Z'), reminders: scheduler });
    expect(reminders.size).toBe(0);
  });
});

describe('tidyToReview after sign-out', () => {
  it('cancels every reminder once the phone’s captured payments are cleared', async () => {
    const store = await storeWith([trip('t1', '2030-05-05')], { t1: 1 });
    const { scheduler, reminders } = fakeScheduler();
    await tidyToReview(store, { now: during, reminders: scheduler });
    await store.clear();
    await tidyToReview(store, { now: during, reminders: scheduler });
    expect(reminders.size).toBe(0);
  });
});

describe('reviewTripOf', () => {
  it('reads the trip a reminder opens, and nothing from a confirmation', () => {
    expect(reviewTripOf({ reviewTripId: 't1' })).toBe('t1');
    expect(reviewTripOf({ capturedId: 'c1', tripId: 't1' })).toBeNull();
    expect(reviewTripOf(null)).toBeNull();
  });
});

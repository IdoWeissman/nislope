import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import type { CaptureTrip } from '../lib/capture';
import { createCaptureStore, memoryKeyValue, type CaptureStore } from '../lib/capturedPayments';
import { CaptureStoreProvider } from '../lib/captureStore';
import { forgetCaptureOnThisPhone, useTidyToReview } from '../lib/toReviewReminders';

function Tidying() {
  useTidyToReview();
  return null;
}

const trip = (id: string, endDate: string): CaptureTrip => ({
  id,
  name: 'Lisbon',
  startDate: '2020-01-01',
  endDate,
  timeZone: 'Europe/Lisbon',
  currency: 'EUR',
  role: 'OWNER',
});

async function phoneWith(trips: CaptureTrip[]) {
  const store = createCaptureStore(memoryKeyValue());
  await store.saveContext({ homeCurrency: null, trips });
  for (const t of trips)
    await store.add({
      tripId: t.id,
      postedAt: '2020-01-02T12:30:00.000Z',
      reason: null,
      suggestion: {
        personal: true,
        amount: '23.40',
        currency: 'EUR',
        category: 'Food',
        description: 'Café Roma',
        date: '2020-01-02',
      },
    });
  return store;
}

const open = (store: CaptureStore) =>
  render(
    <CaptureStoreProvider store={store}>
      <Tidying />
    </CaptureStoreProvider>,
  );

describe('To review after the trip, in the app', () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
    jest.mocked(Notifications.scheduleNotificationAsync).mockClear();
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(undefined as never);
  });

  test('opening the app deletes payments from a trip over a week ago and schedules the reminder for one still on', async () => {
    const store = await phoneWith([trip('old', '2020-01-05'), trip('on', '2099-01-05')]);
    await open(store);
    await waitFor(async () => expect(await store.list('old')).toEqual([]));
    expect(await store.list('on')).toHaveLength(1);
    await waitFor(() =>
      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          identifier: 'to-review-on',
          content: expect.objectContaining({
            title: 'Payments to review',
            body: '1 payment from Lisbon is waiting in To review. It’s deleted from this phone 7 days after the trip.',
            data: { reviewTripId: 'on' },
          }),
          trigger: expect.objectContaining({
            type: 'date',
            date: new Date('2099-01-06T00:00:00.000Z'),
          }),
        }),
      ),
    );
  });

  test('tapping the reminder opens the trip’s Mine tab, once', async () => {
    const store = await phoneWith([]);
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
      actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
      notification: {
        date: 0,
        request: {
          identifier: 'to-review-trip-1',
          trigger: null,
          content: {
            title: 'Payments to review',
            subtitle: null,
            body: '2 payments from Lisbon are waiting in To review.',
            data: { reviewTripId: 'trip-1' },
            sound: null,
            categoryIdentifier: null,
          },
        },
      },
    } as never);
    const first = await open(store);
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/trips/[id]/expenses',
        params: { id: 'trip-1', tab: 'mine' },
      }),
    );
    await first.unmount();
    await open(store);
    await new Promise((r) => setTimeout(r, 20));
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});

describe('signing out', () => {
  const shown = (identifier: string) => ({ request: { identifier } }) as never;

  test('forgets the captured payments, cancels their reminders and clears their notifications', async () => {
    const store = await phoneWith([trip('t1', '2999-01-05')]);
    jest
      .mocked(Notifications.getAllScheduledNotificationsAsync)
      .mockResolvedValueOnce([{ identifier: 'to-review-t1' }, { identifier: 'other' }] as never);
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockResolvedValueOnce([
        shown('captured-cap-1'),
        shown('to-review-t0'),
        shown('trip-update'),
      ]);
    await forgetCaptureOnThisPhone(store);
    expect(await store.list('t1')).toEqual([]);
    expect(await store.context()).toBeNull();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('to-review-t1');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('other');
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith('captured-cap-1');
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith('to-review-t0');
    expect(Notifications.dismissNotificationAsync).not.toHaveBeenCalledWith('trip-update');
  });

  test('still forgets them when the notifications can’t be read', async () => {
    const store = await phoneWith([trip('t1', '2999-01-05')]);
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockRejectedValueOnce(new Error('native'));
    await forgetCaptureOnThisPhone(store);
    expect(await store.list('t1')).toEqual([]);
  });
});

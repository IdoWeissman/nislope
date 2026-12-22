import * as Notifications from 'expo-notifications';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { deviceCaptureStore } from './captureDevice';
import type { CaptureStore } from './capturedPayments';
import { useCaptureStore } from './captureStore';
import { confirmationId } from './confirmations';
import { clearConfirmation } from './notifications';
import { reviewTripOf, tidyToReview, type ReminderScheduler } from './toReviewExpiry';

/**
 * The phone's side of To review after the trip (toReviewExpiry.ts has the rules): the reminder as
 * a scheduled local notification on its own channel, the quiet deletion run when the app opens,
 * comes to the front, To review or the trips context changes, and a capture runs, and the
 * reminder's tap that opens the trip's Mine tab.
 */

/** Android's channel for the reminder (Settings › Notifications shows its name). */
const CHANNEL = 'to-review';
const PREFIX = 'to-review-';

let channel: Promise<unknown> | null = null;
const setUpChannel = () =>
  Platform.OS === 'android'
    ? (channel ??= Notifications.setNotificationChannelAsync(CHANNEL, {
        name: messagesFor().wallet.channelReview,
        importance: Notifications.AndroidImportance.DEFAULT,
      }).catch((error: unknown) => {
        channel = null;
        throw error;
      }))
    : Promise.resolve();

/** Reminders as scheduled notifications, one per trip ("to-review-<trip id>"). */
export const deviceReminders: ReminderScheduler = {
  scheduled: async () =>
    (await Notifications.getAllScheduledNotificationsAsync())
      .map((n) => n.identifier)
      .filter((id) => id.startsWith(PREFIX))
      .map((id) => id.slice(PREFIX.length)),
  schedule: async (reminder) => {
    await setUpChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${reminder.tripId}`,
      content: { title: reminder.title, body: reminder.body, data: reminder.data },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminder.at,
        ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}),
      },
    });
  },
  cancel: (tripId) => Notifications.cancelScheduledNotificationAsync(`${PREFIX}${tripId}`),
};

/**
 * Sign-out: forgets everything capture keeps on this phone (CaptureStore.clear), cancels To
 * review's reminders and clears the captured-payment notifications still in the shade, so nothing
 * of the person who signed out is left. Never throws: what fails stays for the next sign-in's tidy.
 */
export async function forgetCaptureOnThisPhone(
  store: CaptureStore = deviceCaptureStore(),
): Promise<void> {
  await store.clear().catch(() => undefined);
  try {
    for (const tripId of await deviceReminders.scheduled()) await deviceReminders.cancel(tripId);
  } catch {
    // Without a trips context the next tidy cancels them too.
  }
  const ours = (id: string) => id.startsWith(confirmationId('')) || id.startsWith(PREFIX);
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      shown
        .map((n) => n.request.identifier)
        .filter(ours)
        .map((id) => Notifications.dismissNotificationAsync(id)),
    );
  } catch {
    // Nothing more to do: they stay in the shade until swiped away.
  }
}

const running = new WeakMap<CaptureStore, { run: Promise<void>; again: boolean }>();

/**
 * Tidies this phone's To review (tidyToReview with its scheduled notifications) and clears the
 * confirmations of payments it deleted. Runs one at a time per store; calls while one runs fold
 * into a single run after it. Never throws: it's retried at the next chance anyway.
 */
export function tidyThisPhone(store: CaptureStore = deviceCaptureStore()): Promise<void> {
  const current = running.get(store);
  if (current) {
    current.again = true;
    return current.run;
  }
  const state = { run: Promise.resolve(), again: false };
  state.run = (async () => {
    do {
      state.again = false;
      try {
        const deleted = await tidyToReview(store, { reminders: deviceReminders });
        await Promise.all(deleted.map(clearConfirmation));
      } catch {
        // Nothing to tell: the next open, change or capture tries again.
      }
    } while (state.again);
    running.delete(store);
  })();
  running.set(store, state);
  return state.run;
}

/**
 * While signed in: keeps To review tidy (on opening, coming to the front and every change), and
 * opens the trip's Mine tab when its reminder is tapped, once per reminder.
 */
export function useTidyToReview() {
  const store = useCaptureStore();
  useEffect(() => {
    void tidyThisPhone(store);
    const unsubscribe = store.subscribe(() => void tidyThisPhone(store));
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') void tidyThisPhone(store);
    });
    return () => {
      unsubscribe();
      foreground.remove();
    };
  }, [store]);

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const request = response.notification.request;
    const tripId = reviewTripOf(request.content.data);
    if (!tripId) return;
    void store.claim(`${request.identifier}:open`).then((first) => {
      if (!first) return;
      Notifications.clearLastNotificationResponse();
      router.push({ pathname: '/trips/[id]/expenses', params: { id: tripId, tab: 'mine' } });
    });
  }, [response, store]);
}

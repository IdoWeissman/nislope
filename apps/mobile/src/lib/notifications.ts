import { useApolloClient } from '@apollo/client/react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { createApolloClient } from './apollo';
import { deviceCaptureStore } from './captureDevice';
import type { CaptureStore, Confirmer } from './capturedPayments';
import { useCaptureStore } from './captureStore';
import {
  ACTION_ROWS,
  actionLabel,
  answerConfirmation,
  answerOf,
  capturedOf,
  confirmationId,
  CONFIRM_ACTIONS,
  createConfirmer,
  type ActionRow,
  type Notifier,
} from './confirmations';
import type { FilingClient } from './filing';
import { loadToken } from './session';

/**
 * The phone's side of the confirmation right after paying (confirmations.ts has the rules):
 * expo-notifications categories with Shared / Personal / Not a trip expense buttons that run in the
 * background (confirmationTask.ts), the notification permission, and the body tap that opens the
 * prefilled Add expense form.
 */

/** Android's channel for captured-payment notifications (Settings › Notifications shows its name). */
const CHANNEL = 'captured-payments';
/**
 * The quiet channel for a payment that waits for a choice in To review ("Choose the currency in To
 * review."): the same as To review's reminder (toReviewReminders.ts), default importance.
 */
const QUIET_CHANNEL = 'to-review';

/** Show Nislope's notifications while the app is open too ("Simulate a payment" posts one there). */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const categoryId = (row: ActionRow) => `captured-${row}`;

/** The category whose buttons have these labels, in this order. */
function categoryOf(labels: readonly string[]): string | undefined {
  const rows = Object.keys(ACTION_ROWS) as ActionRow[];
  const row = rows.find((r) => ACTION_ROWS[r].map(actionLabel).join('|') === labels.join('|'));
  return row && categoryId(row);
}

let setUp: Promise<void> | null = null;

/** The channel and the button categories, once per launch (the background task's included). */
export function setUpConfirmations(): Promise<void> {
  setUp ??= (async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: messagesFor().wallet.channelConfirm,
        importance: Notifications.AndroidImportance.HIGH,
      });
      await Notifications.setNotificationChannelAsync(QUIET_CHANNEL, {
        name: messagesFor().wallet.channelReview,
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    for (const row of Object.keys(ACTION_ROWS) as ActionRow[])
      await Notifications.setNotificationCategoryAsync(
        categoryId(row),
        ACTION_ROWS[row].map((a) => ({
          identifier: CONFIRM_ACTIONS[a],
          buttonTitle: actionLabel(a),
          // Filed in the background: the app stays closed. Change opens the expense in the app.
          options: { opensAppToForeground: a === 'change' },
        })),
      );
  })().catch((error: unknown) => {
    setUp = null;
    throw error;
  });
  return setUp;
}

/** This phone's notification shade. */
export const deviceNotifier: Notifier = {
  post: async (notice) => {
    await setUpConfirmations();
    await Notifications.scheduleNotificationAsync({
      identifier: notice.identifier,
      content: {
        title: notice.title,
        body: notice.body,
        data: notice.data,
        categoryIdentifier: categoryOf(notice.actions),
      },
      trigger:
        Platform.OS === 'android' ? { channelId: notice.quiet ? QUIET_CHANNEL : CHANNEL } : null,
    });
  },
  dismiss: (identifier) => Notifications.dismissNotificationAsync(identifier),
};

/**
 * Asks for permission to show notifications, if not given yet. True when Nislope may show them.
 * Turning capture on (Settings › Payments) and "Simulate a payment" call it.
 */
export async function askNotificationPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** An Apollo client signed in from the stored session (the app may be closed). */
async function signedInClient(): Promise<FilingClient> {
  const token = await loadToken();
  if (!token) throw new Error('Signed out');
  return createApolloClient(() => token);
}

/**
 * The confirmer for payments captured on this phone (captureNotification's third argument): the
 * native listener's headless capture and "Simulate a payment" pass it. With auto-confirm on it
 * files with `client` (the open app's), else one signed in from the stored session.
 */
export function confirmOnThisPhone(
  store: CaptureStore = deviceCaptureStore(),
  client: FilingClient | (() => Promise<FilingClient>) = signedInClient,
): Confirmer {
  return createConfirmer({ store, notifier: deviceNotifier, client });
}

/** Clears a captured payment's notification once it's filed or dismissed elsewhere (To review, the form). */
export function clearConfirmation(capturedId: string): Promise<void> {
  return deviceNotifier.dismiss(confirmationId(capturedId)).catch(() => undefined);
}

/**
 * A button press reported to the background task (the app closed or in the background): files it
 * with an Apollo client signed in from the stored session.
 */
export async function answerInBackground(response: unknown): Promise<void> {
  const answer = answerOf(response);
  if (!answer) return;
  await answerConfirmation(answer, {
    store: deviceCaptureStore(),
    notifier: deviceNotifier,
    client: signedInClient,
  });
}

/**
 * While signed in: tapping a confirmation's body opens Add expense filled in from the payment;
 * Change (or the body) on auto-confirm's "Added …" opens the filed expense's edit form; and a
 * button pressed with the app open files it (or undoes it) here (in the background the task does).
 * A press is handled once, also when the phone reports it again at the next launch (store.claim).
 */
export function useConfirmationResponses() {
  const client = useApolloClient();
  const store = useCaptureStore();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const answer = response ? answerOf(response) : null;
    if (!answer) return;
    const captured = capturedOf(answer.data);
    if (!captured) return;
    const opensExpense =
      answer.actionIdentifier === CONFIRM_ACTIONS.change ||
      (answer.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && captured.expenseId);
    if (opensExpense && captured.expenseId) {
      const expenseId = captured.expenseId;
      void store.claim(`${answer.notificationId}:open`).then((first) => {
        if (!first) return;
        Notifications.clearLastNotificationResponse();
        void deviceNotifier.dismiss(answer.notificationId).catch(() => undefined);
        router.push({
          pathname: '/trips/[id]/expenses/[expenseId]',
          params: { id: captured.tripId, expenseId },
        });
      });
      return;
    }
    if (answer.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      // A "Removed …" notice's body opens Mine (useTidyToReview, by its reviewTripId), never the
      // form for a payment that no longer waits.
      if (isObject(answer.data) && 'removed' in answer.data) return;
      void store.claim(`${answer.notificationId}:open`).then((first) => {
        if (!first) return;
        Notifications.clearLastNotificationResponse();
        router.push({
          pathname: '/trips/[id]/expenses/add',
          params: { id: captured.tripId, captured: captured.capturedId },
        });
      });
      return;
    }
    // In the background the task files it; the app only answers what was pressed while open.
    if (AppState.currentState !== 'active') return;
    void answerConfirmation(answer, { store, notifier: deviceNotifier, client }).then((outcome) => {
      if (outcome === 'filed' || outcome === 'undone')
        void client.refetchQueries({ include: 'active' });
    });
  }, [response, store, client]);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

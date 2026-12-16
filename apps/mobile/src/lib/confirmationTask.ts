import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { answerInBackground } from './notifications';

/**
 * The background task the confirmation's buttons run in when the app is closed or in the
 * background (Android runs registered notification tasks for action buttons). Defined while the
 * bundle loads (index.ts), before anything renders, as a headless start needs.
 */
export const CONFIRMATION_TASK = 'nislope-captured-payment-answer';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(
  CONFIRMATION_TASK,
  async ({ data }) => {
    await answerInBackground(data).catch(() => undefined);
  },
);

void Notifications.registerTaskAsync(CONFIRMATION_TASK).catch(() => undefined);

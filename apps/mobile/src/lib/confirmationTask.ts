import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { backgroundWork } from './backgroundWork';
import { loadLanguage } from './language';
import { answerInBackground } from './notifications';
import { tidyThisPhone } from './toReviewReminders';

/**
 * The background task the confirmation's buttons run in when the app is closed or in the
 * background (Android runs registered notification tasks for action buttons). Defined while the
 * bundle loads (index.ts), before anything renders, as a headless start needs.
 */
export const CONFIRMATION_TASK = 'nislope-captured-payment-answer';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(CONFIRMATION_TASK, ({ data }) =>
  backgroundWork(async () => {
    await loadLanguage().catch(() => undefined);
    await answerInBackground(data).catch(() => undefined);
    // A payment filed or dismissed here changes its trip's reminder (or cancels it).
    await tidyThisPhone();
  }),
);

void Notifications.registerTaskAsync(CONFIRMATION_TASK).catch(() => undefined);

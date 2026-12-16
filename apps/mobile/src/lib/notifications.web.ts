// The phone's version: each export here has its type, so the two can't drift apart.
import type * as Phone from './notifications';

/**
 * The web preview has no notification shade with buttons: captured payments ("Simulate a payment")
 * only wait in To review there.
 */
export const setUpConfirmations: typeof Phone.setUpConfirmations = async () => undefined;
export const deviceNotifier: typeof Phone.deviceNotifier = {
  post: async () => undefined,
  dismiss: async () => undefined,
};
export const askNotificationPermission: typeof Phone.askNotificationPermission = async () => false;
export const confirmOnThisPhone: typeof Phone.confirmOnThisPhone = () => async () => undefined;
export const clearConfirmation: typeof Phone.clearConfirmation = async () => undefined;
export const answerInBackground: typeof Phone.answerInBackground = async () => undefined;
export const useConfirmationResponses: typeof Phone.useConfirmationResponses = () => undefined;

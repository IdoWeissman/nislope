import type { Confirmer } from './capturedPayments';
import type { Notifier } from './confirmations';

/**
 * The web preview has no notification shade with buttons: captured payments ("Simulate a payment")
 * only wait in To review there.
 */
export const setUpConfirmations = async () => undefined;
export const deviceNotifier: Notifier = {
  post: async () => undefined,
  dismiss: async () => undefined,
};
export const askNotificationPermission = async () => false;
export const confirmOnThisPhone = (): Confirmer => async () => undefined;
export const clearConfirmation = async (_capturedId: string) => undefined;
export const answerInBackground = async (_response: unknown) => undefined;
export function useConfirmationResponses() {}

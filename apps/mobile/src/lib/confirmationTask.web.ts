import type * as Phone from './confirmationTask';

/** The web preview has no notification buttons: nothing runs in the background. */
export const CONFIRMATION_TASK: typeof Phone.CONFIRMATION_TASK = 'nislope-captured-payment-answer';

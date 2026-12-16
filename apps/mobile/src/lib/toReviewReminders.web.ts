import { useEffect } from 'react';
import { deviceCaptureStore } from './captureDevice';
import { useCaptureStore } from './captureStore';
import { tidyToReview } from './toReviewExpiry';
// The phone's version: each export here has its type, so the two can't drift apart.
import type * as Phone from './toReviewReminders';

/**
 * The web preview shows no notifications: To review is only deleted 7 days after the trip, with no
 * reminder before.
 */
export const deviceReminders: typeof Phone.deviceReminders = {
  scheduled: async () => [],
  schedule: async () => undefined,
  cancel: async () => undefined,
};

export const tidyThisPhone: typeof Phone.tidyThisPhone = async (store = deviceCaptureStore()) => {
  await tidyToReview(store).catch(() => undefined);
};

/** Sign-out: forgets everything capture keeps here (no notifications on the web preview). */
export const forgetCaptureOnThisPhone: typeof Phone.forgetCaptureOnThisPhone = async (
  store = deviceCaptureStore(),
) => {
  await store.clear().catch(() => undefined);
};

export const useTidyToReview: typeof Phone.useTidyToReview = () => {
  const store = useCaptureStore();
  useEffect(() => {
    void tidyThisPhone(store);
  }, [store]);
};

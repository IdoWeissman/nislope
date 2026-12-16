import { useEffect } from 'react';
import { deviceCaptureStore } from './captureDevice';
import type { CaptureStore } from './capturedPayments';
import { useCaptureStore } from './captureStore';
import { tidyToReview } from './toReviewExpiry';

/**
 * The web preview shows no notifications: To review is only deleted 7 days after the trip, with no
 * reminder before.
 */
export async function tidyThisPhone(store: CaptureStore = deviceCaptureStore()): Promise<void> {
  await tidyToReview(store).catch(() => undefined);
}

/** Sign-out: forgets everything capture keeps here (no notifications on the web preview). */
export async function forgetCaptureOnThisPhone(
  store: CaptureStore = deviceCaptureStore(),
): Promise<void> {
  await store.clear().catch(() => undefined);
}

export function useTidyToReview() {
  const store = useCaptureStore();
  useEffect(() => {
    void tidyThisPhone(store);
  }, [store]);
}

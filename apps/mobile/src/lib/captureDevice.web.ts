import { createCaptureStore, memoryKeyValue, type CaptureStore } from './capturedPayments';
// The phone's version: each export here has its type, so the two can't drift apart.
import type * as Phone from './captureDevice';

let store: CaptureStore | null = null;

/**
 * The web preview has no SQLite file: localStorage stands in (as for the session token,
 * session.ts), or memory where there's none.
 */
export const deviceCaptureStore: typeof Phone.deviceCaptureStore = () => {
  if (!store) {
    const local = globalThis.localStorage;
    store = createCaptureStore(
      local
        ? {
            getItem: async (key) => local.getItem(`nislope.${key}`),
            setItem: async (key, value) => local.setItem(`nislope.${key}`, value),
            removeItem: async (key) => local.removeItem(`nislope.${key}`),
          }
        : memoryKeyValue(),
    );
  }
  return store;
};

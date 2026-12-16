import { createCaptureStore, memoryKeyValue, type CaptureStore } from './capturedPayments';

let store: CaptureStore | null = null;

/**
 * The web preview has no SQLite file: localStorage stands in (as for the session token,
 * session.ts), or memory where there's none.
 */
export function deviceCaptureStore(): CaptureStore {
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
}

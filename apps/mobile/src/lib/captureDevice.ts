import { SQLiteStorage } from 'expo-sqlite/kv-store';
import { createCaptureStore, type CaptureStore } from './capturedPayments';

let store: CaptureStore | null = null;

/** This phone's captured payments, in an SQLite key-value file (opened on first use). */
export function deviceCaptureStore(): CaptureStore {
  if (!store) {
    const db = new SQLiteStorage('nislope-capture.db');
    store = createCaptureStore({
      getItem: (key) => db.getItemAsync(key),
      setItem: (key, value) => db.setItemAsync(key, value),
      removeItem: async (key) => void (await db.removeItemAsync(key)),
    });
  }
  return store;
}

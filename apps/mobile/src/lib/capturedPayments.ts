import {
  placeCapture,
  type CaptureContext,
  type Placement,
  type ReviewReason,
  type Suggestion,
  type WalletNotification,
} from './capture';

/**
 * The on-phone store of captured payments (ADR 0003: they stay on the phone until filed). The
 * screens and the capture path share it; it keeps To review and the trips context that capture
 * places payments with, so a payment can be placed with no network. Cleared on sign-out.
 */

/** A captured payment waiting in its trip's To review. */
export interface CapturedPayment {
  id: string;
  tripId: string;
  /** When Wallet posted it (ISO instant). */
  postedAt: string;
  /** Why it can't be filed in one tap; null when the suggestion is complete. */
  reason: ReviewReason | null;
  suggestion: Suggestion;
}

/** The small async key-value storage the store keeps its data in (SQLite on the phone). */
export interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** This phone's own capture settings (each phone decides for itself). */
export interface CaptureSettings {
  /** "Add payments from Google Wallet" (Settings · Payments, Android). */
  walletCapture: boolean;
}

const DEFAULT_SETTINGS: CaptureSettings = { walletCapture: false };

export interface CaptureStore {
  /** The trips and home currency last loaded, or null before the first load. */
  context(): Promise<CaptureContext | null>;
  saveContext(context: CaptureContext): Promise<void>;
  /** A trip's To review, newest first. */
  list(tripId: string): Promise<CapturedPayment[]>;
  add(payment: Omit<CapturedPayment, 'id'>): Promise<CapturedPayment>;
  /** Filed or dismissed ("Not a trip expense"): gone from the phone. */
  remove(id: string): Promise<void>;
  settings(): Promise<CaptureSettings>;
  saveSettings(change: Partial<CaptureSettings>): Promise<void>;
  /** Sign-out: every captured payment, the trips context and this phone's capture settings. */
  clear(): Promise<void>;
  /** Called after every change; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

const PAYMENTS = 'captured-payments';
const CONTEXT = 'capture-context';
const SETTINGS = 'capture-settings';

/** Storage in memory: tests, and the fallback where the phone has none. */
export function memoryKeyValue(): KeyValue {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  };
}

function parse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let counter = 0;
const newId = () => `cap-${Date.now().toString(36)}-${(counter++).toString(36)}`;

export function createCaptureStore(kv: KeyValue): CaptureStore {
  const listeners = new Set<() => void>();
  // Writes run one after another, so two captures at once can't lose one.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.catch(() => undefined);
    return next;
  };
  const all = async () => parse<CapturedPayment[]>(await kv.getItem(PAYMENTS), []);
  const settings = async (): Promise<CaptureSettings> => ({
    ...DEFAULT_SETTINGS,
    ...parse<Partial<CaptureSettings>>(await kv.getItem(SETTINGS), {}),
  });
  const changed = () => listeners.forEach((l) => l());
  const write = async (payments: CapturedPayment[]) => {
    await kv.setItem(PAYMENTS, JSON.stringify(payments));
    changed();
  };

  return {
    context: async () => parse<CaptureContext | null>(await kv.getItem(CONTEXT), null),
    saveContext: (context) => serial(() => kv.setItem(CONTEXT, JSON.stringify(context))),
    list: async (tripId) =>
      (await all())
        .filter((p) => p.tripId === tripId)
        .sort((a, b) => b.postedAt.localeCompare(a.postedAt)),
    add: (payment) =>
      serial(async () => {
        const saved = { id: newId(), ...payment };
        await write([...(await all()), saved]);
        return saved;
      }),
    settings,
    saveSettings: (change) =>
      serial(async () =>
        kv.setItem(SETTINGS, JSON.stringify({ ...(await settings()), ...change })),
      ),
    remove: (id) => serial(async () => write((await all()).filter((p) => p.id !== id))),
    clear: () =>
      serial(async () => {
        await kv.removeItem(PAYMENTS);
        await kv.removeItem(CONTEXT);
        await kv.removeItem(SETTINGS);
        changed();
      }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/**
 * The capture path: places a Wallet notification with the phone's trips context and keeps it in
 * To review unless the rules ignore it. Real capture (the native listener) and "Simulate a payment"
 * both come through here.
 */
export async function captureNotification(
  notification: WalletNotification,
  store: CaptureStore,
): Promise<Placement> {
  const context = await store.context();
  if (!context) return { kind: 'ignore' };
  const placed = placeCapture(notification, context);
  if (placed.kind === 'ignore') return placed;
  await store.add({
    tripId: placed.tripId,
    postedAt: notification.postedAt,
    reason: placed.kind === 'toReview' ? placed.reason : null,
    suggestion: placed.suggestion,
  });
  return placed;
}

/** A made-up English Wallet payment for "Simulate a payment" (development builds only). */
export function simulatedPayment(now = new Date()): WalletNotification {
  return { title: 'Café Roma', text: '€23.40 with Visa •••• 4242', postedAt: now.toISOString() };
}

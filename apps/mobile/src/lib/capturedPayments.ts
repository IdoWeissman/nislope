import {
  placeCapture,
  rememberChoice,
  type CaptureContext,
  type MerchantChoice,
  type MerchantMemory,
  type Placement,
  type ReviewReason,
  type Suggestion,
  type WalletNotification,
} from './capture';
import { formatMoney, toNumber } from './format';

/**
 * The on-phone store of captured payments (ADR 0003: they stay on the phone until filed). The
 * screens and the capture path share it; it keeps To review and the trips context that capture
 * places payments with, so a payment can be placed with no network. Cleared on sign-out.
 */

/** A captured payment waiting in its trip's To review. */
export interface CapturedPayment {
  id: string;
  /** Its trip; the first of `tripIds` while it's not known which. */
  tripId: string;
  /**
   * Trips that overlap on the day it was paid (reason `overlappingTrips`): it waits once, in To
   * review on each of them, until I choose one (chooseTrip).
   */
  tripIds?: string[];
  /** The notification as Wallet posted it, kept to place it again on the chosen trip. */
  notification?: WalletNotification;
  /** When Wallet posted it (ISO instant). */
  postedAt: string;
  /** Android's key for Wallet's notification: an update to it replaces this payment (add). */
  notificationKey?: string;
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
  /**
   * "Confirm each payment automatically" (auto-confirm): each payment that could be filed in one
   * tap is filed as the suggestion. Only while `walletCapture` is on.
   */
  autoConfirm: boolean;
  /** "Not now" on the Mine tab's offer to turn capture on: it isn't shown again on this phone. */
  offerDismissed: boolean;
}

const DEFAULT_SETTINGS: CaptureSettings = {
  walletCapture: false,
  autoConfirm: false,
  offerDismissed: false,
};

export interface CaptureStore {
  /** The trips and home currency last loaded, or null before the first load. */
  context(): Promise<CaptureContext | null>;
  /** Keeps the trips context; once `refreshed`, it stays so until sign-out (clear). */
  saveContext(context: CaptureContext): Promise<void>;
  /** A trip's To review, newest first. */
  list(tripId: string): Promise<CapturedPayment[]>;
  /** Every captured payment on the phone, whatever its trip. */
  listAll(): Promise<CapturedPayment[]>;
  /**
   * Keeps a newly captured payment. One with the `notificationKey` of a payment still waiting (Wallet
   * updated its notification) replaces that payment, under the same id.
   */
  add(payment: Omit<CapturedPayment, 'id'>): Promise<CapturedPayment>;
  /** One captured payment, wherever it waits; null once it's filed or dismissed. */
  get(id: string): Promise<CapturedPayment | null>;
  /** Replaces a payment that still waits (same id); nothing when it's gone. */
  put(payment: CapturedPayment): Promise<void>;
  /** Filed or dismissed ("Not a trip expense"): gone from the phone. */
  remove(id: string): Promise<void>;
  settings(): Promise<CaptureSettings>;
  saveSettings(change: Partial<CaptureSettings>): Promise<void>;
  /** My last choice at each merchant on each trip. */
  memory(): Promise<MerchantMemory>;
  /** Every filing (a button, To review, the form) makes its choice the merchant's last one. */
  remember(tripId: string, merchant: string, choice: MerchantChoice): Promise<void>;
  /**
   * True the first time it's asked about a key, false after: a notification press is handled
   * once, however often the phone reports it. Remembers the last 50 keys.
   */
  claim(key: string): Promise<boolean>;
  /**
   * Sign-out: every captured payment, the trips context, this phone's capture settings, merchant
   * memory and the answered notifications.
   */
  clear(): Promise<void>;
  /** Called after every change; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

const PAYMENTS = 'captured-payments';
const CONTEXT = 'capture-context';
const SETTINGS = 'capture-settings';
const MEMORY = 'merchant-memory';
const CLAIMED = 'claimed-answers';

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
  const context = async () => parse<CaptureContext | null>(await kv.getItem(CONTEXT), null);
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
    context,
    saveContext: (next) =>
      serial(async () => {
        const refreshed = next.refreshed || (await context())?.refreshed;
        await kv.setItem(CONTEXT, JSON.stringify(refreshed ? { ...next, refreshed } : next));
      }),
    listAll: all,
    list: async (tripId) =>
      (await all())
        .filter((p) => p.tripId === tripId || p.tripIds?.includes(tripId))
        .sort((a, b) => b.postedAt.localeCompare(a.postedAt)),
    add: (payment) =>
      serial(async () => {
        const payments = await all();
        const key = payment.notificationKey;
        const updated = key ? payments.find((p) => p.notificationKey === key) : undefined;
        const saved = { id: updated?.id ?? newId(), ...payment };
        await write(
          updated ? payments.map((p) => (p.id === updated.id ? saved : p)) : [...payments, saved],
        );
        return saved;
      }),
    settings,
    saveSettings: (change) =>
      serial(async () =>
        kv.setItem(SETTINGS, JSON.stringify({ ...(await settings()), ...change })),
      ),
    get: async (id) => (await all()).find((p) => p.id === id) ?? null,
    put: (payment) =>
      serial(async () => {
        const payments = await all();
        if (!payments.some((p) => p.id === payment.id)) return;
        await write(payments.map((p) => (p.id === payment.id ? payment : p)));
      }),
    remove: (id) => serial(async () => write((await all()).filter((p) => p.id !== id))),
    memory: async () => parse<MerchantMemory>(await kv.getItem(MEMORY), {}),
    remember: (tripId, merchant, choice) =>
      serial(async () => {
        const memory = parse<MerchantMemory>(await kv.getItem(MEMORY), {});
        await kv.setItem(MEMORY, JSON.stringify(rememberChoice(memory, tripId, merchant, choice)));
      }),
    claim: (key) =>
      serial(async () => {
        const claimed = parse<string[]>(await kv.getItem(CLAIMED), []);
        if (claimed.includes(key)) return false;
        await kv.setItem(CLAIMED, JSON.stringify([...claimed, key].slice(-50)));
        return true;
      }),
    clear: () =>
      serial(async () => {
        await kv.removeItem(CLAIMED);
        await kv.removeItem(PAYMENTS);
        await kv.removeItem(CONTEXT);
        await kv.removeItem(SETTINGS);
        await kv.removeItem(MEMORY);
        changed();
      }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/**
 * Asks me right after I pay what a captured payment was (the confirmation notification), or with
 * auto-confirm (`auto`) files it as the suggestion and says so.
 */
export type Confirmer = (payment: CapturedPayment, how?: 'ask' | 'auto') => Promise<void>;

/** Where a captured payment was placed, and `filed` when auto-confirm filed it straight away. */
export type Captured = Placement & { filed?: true };

const keyOf = (n: WalletNotification) =>
  n.notificationKey ? { notificationKey: n.notificationKey } : {};

/**
 * The capture path: places a Wallet notification with the phone's trips context and merchant
 * memory, and keeps it in To review unless the rules ignore it. A payment that can be filed in one
 * tap is then handed to `confirm` (the confirmation notification, or with auto-confirm on, filing
 * it straight away); it stays in To review until it's answered or filed, also when the
 * confirmation can't be shown or filing fails (then it isn't `filed`). Real capture (the native listener,
 * through onWalletNotification) and "Simulate a payment" both come through here.
 */
export async function captureNotification(
  notification: WalletNotification,
  store: CaptureStore,
  confirm?: Confirmer,
): Promise<Captured> {
  const context = await store.context();
  if (!context) return { kind: 'ignore' };
  const withMemory = { ...context, memory: await store.memory() };
  const settings = await store.settings();
  const placed = placeCapture(notification, {
    ...withMemory,
    autoConfirm: settings.walletCapture && settings.autoConfirm,
  });
  if (placed.kind === 'ignore') return placed;
  if (placed.kind === 'askTrip') {
    // Shown on each trip with the first one's reading until I choose (never confirmed or filed).
    const first = placeCapture(notification, withMemory, placed.tripIds[0]);
    if (first.kind !== 'toReview' && first.kind !== 'confirm') return { kind: 'ignore' };
    const waiting = await store.add({
      tripId: first.tripId,
      tripIds: placed.tripIds,
      notification,
      postedAt: notification.postedAt,
      ...keyOf(notification),
      reason: 'overlappingTrips',
      suggestion: first.suggestion,
    });
    // A quiet notice: choose the trip in To review (never confirmed or filed).
    await confirm?.(waiting, 'ask').catch(() => undefined);
    return placed;
  }
  const saved = await store.add({
    tripId: placed.tripId,
    postedAt: notification.postedAt,
    ...keyOf(notification),
    reason: placed.kind === 'toReview' ? placed.reason : null,
    suggestion: placed.suggestion,
  });
  if (!confirm) return placed;
  if (placed.kind === 'toReview') {
    // A quiet notice for a payment waiting for a choice (which currency); none for one unread.
    if (placed.reason === 'unclearCurrency') await confirm(saved, 'ask').catch(() => undefined);
    return placed;
  }
  await confirm(saved, placed.kind === 'autoFile' ? 'auto' : 'ask').catch(() => undefined);
  // Auto-confirm filed it (it left the phone), or it waits in To review.
  return (await store.get(saved.id)) ? placed : { ...placed, filed: true };
}

/**
 * A payment from overlapping trips as it would wait on one of them: placed again on that trip
 * alone (its currency, time zone, my role and memory there). Null when it isn't one of its trips.
 */
export function placedOn(
  payment: CapturedPayment,
  context: CaptureContext,
  tripId: string,
): CapturedPayment | null {
  if (!payment.notification || !payment.tripIds?.includes(tripId)) return null;
  const placed = placeCapture(payment.notification, context, tripId);
  if (placed.kind !== 'toReview' && placed.kind !== 'confirm') return null;
  return {
    id: payment.id,
    tripId,
    postedAt: payment.postedAt,
    reason: placed.kind === 'toReview' ? placed.reason : null,
    suggestion: placed.suggestion,
  };
}

/**
 * "Which trip?" answered for a payment from overlapping trips: placed again on that trip and kept
 * in its To review only. Returns the payment as it now waits, or null when it's gone or wasn't on
 * that trip's dates.
 */
export async function chooseTrip(
  store: CaptureStore,
  id: string,
  tripId: string,
): Promise<CapturedPayment | null> {
  const payment = await store.get(id);
  const context = await store.context();
  if (!payment || !context) return null;
  const moved = placedOn(payment, { ...context, memory: await store.memory() }, tripId);
  if (moved) await store.put(moved);
  return moved;
}

/**
 * "Which currency?" answered for a payment whose symbol could be several: it can now be filed in
 * one tap. Returns the payment as it now waits, or null when it's gone.
 */
export async function chooseCurrency(
  store: CaptureStore,
  id: string,
  currency: string,
): Promise<CapturedPayment | null> {
  const payment = await store.get(id);
  if (!payment || payment.reason === 'unreadable' || payment.reason === 'overlappingTrips')
    return null;
  const { currencies: _asked, ...suggestion } = payment.suggestion;
  const chosen: CapturedPayment = {
    ...payment,
    reason: null,
    suggestion: { ...suggestion, currency },
  };
  await store.put(chosen);
  return chosen;
}

/** A captured payment's amount as shown ("€23.40"); the bare figure while its currency is unclear. */
export function amountOf({ suggestion: s }: Pick<CapturedPayment, 'suggestion'>): string {
  return s.currency ? formatMoney(toNumber(s.amount), s.currency) : s.amount;
}

/**
 * A made-up English payment made with Google Wallet, for "Simulate a payment" (development builds
 * only).
 */
export function simulatedPayment(now = new Date()): WalletNotification {
  return { title: 'Café Roma', text: '€23.40 with Visa •••• 4242', postedAt: now.toISOString() };
}

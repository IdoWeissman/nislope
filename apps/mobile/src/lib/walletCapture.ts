import {
  captureNotification,
  simulatedPayment,
  type Captured,
  type CaptureStore,
  type Confirmer,
} from './capturedPayments';

/**
 * Real capture (Android): the native listener (modules/wallet-listener) passes on each
 * notification Google Wallet posts, and the headless task named here hands it to
 * `onWalletNotification`, with the app open or closed.
 */
export const WALLET_NOTIFICATION_TASK = 'NislopeWalletNotification';

/**
 * What the native listener sends: Wallet's title and text, when it was posted (epoch ms), and
 * Android's key for the notification (the same key when Wallet updates it in place).
 */
interface PostedNotification {
  title: string;
  text: string;
  postedAt: number;
  notificationKey?: string;
}

function isPosted(data: unknown): data is PostedNotification {
  if (typeof data !== 'object' || data === null) return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.title === 'string' &&
    typeof d.text === 'string' &&
    typeof d.postedAt === 'number' &&
    Number.isFinite(d.postedAt) &&
    (d.notificationKey === undefined || typeof d.notificationKey === 'string')
  );
}

/** "Simulate a payment" (development builds): the made-up payment as the native listener hands it. */
export function simulatedPosting(now = new Date()): PostedNotification {
  const { title, text } = simulatedPayment(now);
  return { title, text, postedAt: now.getTime() };
}

/**
 * A Google Wallet notification: placed through the capture path while this phone's "Add payments
 * from Google Wallet" is on; dropped otherwise (access can outlive the switch, e.g. after
 * sign-out). Returns null when it was dropped. `confirm` posts the confirmation right after paying
 * (index.ts passes confirmOnThisPhone).
 */
export async function onWalletNotification(
  data: unknown,
  store: CaptureStore,
  confirm?: Confirmer,
): Promise<Captured | null> {
  if (!isPosted(data)) return null;
  if (!(await store.settings()).walletCapture) return null;
  return captureNotification(
    {
      title: data.title,
      text: data.text,
      postedAt: new Date(data.postedAt).toISOString(),
      ...(data.notificationKey ? { notificationKey: data.notificationKey } : {}),
    },
    store,
    confirm,
  );
}

/**
 * The headless task's whole run for one notification (index.ts): captures it, then tidies To
 * review (old trips' payments deleted, the after-trip reminder scheduled) whatever happened. Never
 * rejects: a failed capture loses only that payment, and the next run tries the tidy again.
 */
export async function runWalletTask(
  data: unknown,
  store: CaptureStore,
  { confirm, tidy }: { confirm?: Confirmer; tidy: (store: CaptureStore) => Promise<void> },
): Promise<void> {
  try {
    await onWalletNotification(data, store, confirm);
  } catch {
    // Nothing to tell: the payment simply isn't captured.
  } finally {
    await tidy(store).catch(() => undefined);
  }
}

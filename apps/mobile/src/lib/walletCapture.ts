import type { Placement } from './capture';
import { captureNotification, type CaptureStore, type Confirmer } from './capturedPayments';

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
): Promise<Placement | null> {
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

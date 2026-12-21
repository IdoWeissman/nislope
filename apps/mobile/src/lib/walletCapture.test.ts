import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CaptureContext } from './capture';
import { createCaptureStore, memoryKeyValue, type CapturedPayment } from './capturedPayments';
import { onWalletNotification, runWalletTask, WALLET_NOTIFICATION_TASK } from './walletCapture';

const context: CaptureContext = {
  homeCurrency: 'ILS',
  trips: [
    {
      id: 'trip-1',
      startDate: '2030-05-01',
      endDate: '2030-05-05',
      timeZone: 'Europe/Lisbon',
      currency: 'EUR',
      role: 'OWNER',
    },
  ],
};
/** What the native listener hands the headless task: Wallet's title and text, and its post time. */
const posted = {
  title: 'Café Roma',
  text: '€23.40 with Visa •••• 4242',
  postedAt: Date.parse('2030-05-02T12:30:00.000Z'),
};

async function phone() {
  const store = createCaptureStore(memoryKeyValue());
  await store.saveContext(context);
  return store;
}

describe('a Google Wallet notification reaching the phone', () => {
  it('is captured into its trip’s To review when capture is on', async () => {
    const store = await phone();
    await store.saveSettings({ walletCapture: true });
    await onWalletNotification(posted, store);
    const [payment] = await store.list('trip-1');
    expect(payment).toMatchObject({
      postedAt: '2030-05-02T12:30:00.000Z',
      suggestion: { amount: '23.40', currency: 'EUR', description: 'Café Roma' },
    });
  });

  it('asks for its confirmation right after paying, unless it couldn’t be read', async () => {
    const store = await phone();
    await store.saveSettings({ walletCapture: true });
    const confirmed: CapturedPayment[] = [];
    const confirm = async (p: CapturedPayment) => void confirmed.push(p);
    await onWalletNotification(posted, store, confirm);
    expect(confirmed).toEqual(await store.list('trip-1'));

    // A payment the phone can't read waits in To review with no confirmation (no amount to ask about).
    await onWalletNotification(
      { ...posted, text: 'Paid with Visa •••• 4242', postedAt: posted.postedAt + 60_000 },
      store,
      confirm,
    );
    expect(await store.list('trip-1')).toHaveLength(2);
    expect(confirmed).toHaveLength(1);
  });

  it('replaces the unanswered captured payment when Wallet updates its notification', async () => {
    const store = await phone();
    await store.saveSettings({ walletCapture: true });
    const confirmed: CapturedPayment[] = [];
    const confirm = async (p: CapturedPayment) => void confirmed.push(p);
    const key = '0|com.google.android.apps.walletnfcrel|7|null|10123';
    await onWalletNotification({ ...posted, notificationKey: key }, store, confirm);
    // Wallet rewrites the same notification once the merchant's name is known.
    await onWalletNotification(
      {
        ...posted,
        title: 'Café Roma Chiado',
        notificationKey: key,
        postedAt: posted.postedAt + 5_000,
      },
      store,
      confirm,
    );
    const waiting = await store.list('trip-1');
    expect(waiting).toHaveLength(1);
    expect(waiting[0]!.suggestion.description).toBe('Café Roma Chiado');
    // The confirmation is asked again under the same payment, so it replaces the first one.
    expect(confirmed.map((p) => p.id)).toEqual([waiting[0]!.id, waiting[0]!.id]);

    // Another notification (another key) is another payment.
    await onWalletNotification({ ...posted, notificationKey: `${key}-2` }, store, confirm);
    expect(await store.list('trip-1')).toHaveLength(2);
  });

  it('is dropped when capture is off on this phone', async () => {
    const store = await phone();
    await onWalletNotification(posted, store);
    await store.saveSettings({ walletCapture: true });
    await store.saveSettings({ walletCapture: false });
    await onWalletNotification(posted, store);
    expect(await store.list('trip-1')).toEqual([]);
  });

  it('is dropped when the listener hands over something unusable', async () => {
    const store = await phone();
    await store.saveSettings({ walletCapture: true });
    await onWalletNotification({ title: 'Café Roma' }, store);
    await onWalletNotification(null, store);
    expect(await store.list('trip-1')).toEqual([]);
  });
});

describe('the headless task for each notification', () => {
  it('always tidies To review afterwards, and never rejects', async () => {
    const store = await phone();
    await store.saveSettings({ walletCapture: true });
    const tidied: string[] = [];
    const failing = { ...store, add: () => Promise.reject(new Error('disk full')) };
    await expect(
      runWalletTask(posted, failing, {
        tidy: async () => void tidied.push('tidy'),
      }),
    ).resolves.toBeUndefined();
    expect(tidied).toEqual(['tidy']);

    await runWalletTask(posted, store, { tidy: async () => void tidied.push('tidy') });
    expect(await store.list('trip-1')).toHaveLength(1);
    expect(tidied).toEqual(['tidy', 'tidy']);
  });
});

describe('the phone’s capture switch', () => {
  it('is off until turned on, stays with the phone, and is forgotten on sign-out', async () => {
    const kv = memoryKeyValue();
    const store = createCaptureStore(kv);
    const off = { walletCapture: false, autoConfirm: false, offerDismissed: false };
    expect(await store.settings()).toEqual(off);
    await store.saveSettings({ walletCapture: true, autoConfirm: true });
    expect(await createCaptureStore(kv).settings()).toEqual({
      walletCapture: true,
      autoConfirm: true,
      offerDismissed: false,
    });
    await store.clear();
    expect(await store.settings()).toEqual(off);
  });
});

describe('the native listener (modules/wallet-listener, built by CI only)', () => {
  const android = fileURLToPath(
    new URL('../../modules/wallet-listener/android/src/main/', import.meta.url),
  );
  const kotlin = (name: string) =>
    readFileSync(`${android}java/app/nislope/walletlistener/${name}.kt`, 'utf8');

  it('starts the headless task by the name the app registers', () => {
    expect(kotlin('WalletHeadlessTaskService')).toContain(
      `const val WALLET_NOTIFICATION_TASK = "${WALLET_NOTIFICATION_TASK}"`,
    );
  });

  it('hands over what onWalletNotification reads', () => {
    const listener = kotlin('WalletNotificationListener');
    for (const key of ['title', 'text', 'postedAt', 'notificationKey'])
      expect(listener).toContain(`"${key}"`);
  });

  it('declares its services and the wake lock in its own manifest, merged into the app’s', () => {
    const manifest = readFileSync(`${android}AndroidManifest.xml`, 'utf8');
    expect(manifest).toContain('android.permission.WAKE_LOCK');
    expect(manifest).toMatch(
      /android:name="app\.nislope\.walletlistener\.WalletNotificationListener"\s+android:exported="true"\s+android:permission="android\.permission\.BIND_NOTIFICATION_LISTENER_SERVICE"/,
    );
    expect(manifest).toMatch(
      /android:name="app\.nislope\.walletlistener\.WalletHeadlessTaskService"\s+android:exported="false"/,
    );
  });
});

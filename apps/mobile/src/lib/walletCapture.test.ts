import { describe, expect, it } from 'vitest';
import type { CaptureContext } from './capture';
import { createCaptureStore, memoryKeyValue, type CapturedPayment } from './capturedPayments';
import { onWalletNotification } from './walletCapture';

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

describe('the phone’s capture switch', () => {
  it('is off until turned on, stays with the phone, and is forgotten on sign-out', async () => {
    const kv = memoryKeyValue();
    const store = createCaptureStore(kv);
    const off = { walletCapture: false, autoConfirm: false };
    expect(await store.settings()).toEqual(off);
    await store.saveSettings({ walletCapture: true, autoConfirm: true });
    expect(await createCaptureStore(kv).settings()).toEqual({
      walletCapture: true,
      autoConfirm: true,
    });
    await store.clear();
    expect(await store.settings()).toEqual(off);
  });
});

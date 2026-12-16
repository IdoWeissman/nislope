import { describe, expect, it } from 'vitest';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addWalletServices } = require('./app.plugin.js');

/** The manifest `expo prebuild` starts from: the app with its main activity, no services. */
const manifest = () => ({
  manifest: {
    $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
    application: [{ $: { 'android:name': '.MainApplication' }, activity: [] }],
  },
});

const LISTENER = 'app.nislope.walletlistener.WalletNotificationListener';
const TASK = 'app.nislope.walletlistener.WalletHeadlessTaskService';

describe('the Wallet listener config plugin', () => {
  it('declares a notification listener only Android itself can bind, and the capture task', () => {
    const services = addWalletServices(manifest()).manifest.application[0].service;
    expect(services).toEqual([
      {
        $: {
          'android:name': LISTENER,
          'android:label': '@string/app_name',
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.service.notification.NotificationListenerService' } },
            ],
          },
        ],
      },
      { $: { 'android:name': TASK, 'android:exported': 'false' } },
    ]);
  });

  it('keeps other services and adds its own once, however often prebuild runs', () => {
    const start = manifest();
    const other = { $: { 'android:name': 'com.example.Other' } };
    Object.assign(start.manifest.application[0]!, { service: [other] });
    const twice = addWalletServices(addWalletServices(start));
    const names = twice.manifest.application[0].service.map(
      (s: { $: Record<string, string> }) => s.$['android:name'],
    );
    expect(names).toEqual(['com.example.Other', LISTENER, TASK]);
  });
});

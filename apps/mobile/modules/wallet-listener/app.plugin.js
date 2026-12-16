/**
 * Config plugin for the Wallet listener (Android): adds its two services to the app's manifest.
 *
 * - WalletNotificationListener: Android binds it once the person allows Nislope to read
 *   notifications (Settings · Payments). Only the system may bind it (the bind permission).
 * - WalletHeadlessTaskService: runs the JavaScript capture task for each Google Wallet
 *   notification, with the app open or closed. Not reachable from other apps.
 */
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const PACKAGE = 'app.nislope.walletlistener';
const LISTENER = `${PACKAGE}.WalletNotificationListener`;
const TASK = `${PACKAGE}.WalletHeadlessTaskService`;

/** @param {AndroidConfig.Manifest.AndroidManifest} manifest */
function addWalletServices(manifest) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const others = (app.service ?? []).filter((s) => ![LISTENER, TASK].includes(s.$['android:name']));
  app.service = [
    ...others,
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
  ];
  return manifest;
}

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withWalletListener = (config) =>
  withAndroidManifest(config, (mod) => {
    mod.modResults = addWalletServices(mod.modResults);
    return mod;
  });

module.exports = withWalletListener;
module.exports.addWalletServices = addWalletServices;

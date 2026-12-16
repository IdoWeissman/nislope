/**
 * The app's entry. Two background tasks must exist before the app renders (a headless start renders
 * nothing), so they're set up here while the bundle loads, then Expo Router starts the app:
 * - the confirmation buttons' task (confirmationTask.ts), which files an answer with the app closed;
 * - the Google Wallet headless task (Android): the native listener (modules/wallet-listener) starts
 *   it for each Wallet notification, with the app open or closed.
 */
import './src/lib/confirmationTask';
import { AppRegistry, Platform } from 'react-native';
import { deviceCaptureStore } from './src/lib/captureDevice';
import { onWalletNotification, WALLET_NOTIFICATION_TASK } from './src/lib/walletCapture';
import 'expo-router/entry';

if (Platform.OS === 'android')
  AppRegistry.registerHeadlessTask(WALLET_NOTIFICATION_TASK, () => async (data) => {
    await onWalletNotification(data, deviceCaptureStore());
  });

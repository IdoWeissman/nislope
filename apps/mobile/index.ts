/**
 * The app's entry: Expo Router, plus the headless task that captures Google Wallet payments
 * (Android). The native listener (modules/wallet-listener) starts it for each Wallet notification,
 * with the app open or closed, so it is registered here, before any screen loads.
 */
import 'expo-router/entry';
import { AppRegistry, Platform } from 'react-native';
import { deviceCaptureStore } from './src/lib/captureDevice';
import { onWalletNotification, WALLET_NOTIFICATION_TASK } from './src/lib/walletCapture';

if (Platform.OS === 'android')
  AppRegistry.registerHeadlessTask(WALLET_NOTIFICATION_TASK, () => async (data) => {
    await onWalletNotification(data, deviceCaptureStore());
  });

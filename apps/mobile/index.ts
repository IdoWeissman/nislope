/**
 * The app's entry. Two background tasks must exist before the app renders (a headless start renders
 * nothing), so they're set up here while the bundle loads, then Expo Router starts the app:
 * - the confirmation buttons' task (confirmationTask.ts), which files an answer with the app closed;
 * - the Google Wallet headless task (Android): the native listener (modules/wallet-listener) starts
 *   it for each Wallet notification, with the app open or closed, and each payment it captures
 *   posts its confirmation (or, with auto-confirm on, is filed and says "Added …"), then tidies To
 *   review (runWalletTask).
 */
import './src/lib/confirmationTask';
import { AppRegistry, Platform } from 'react-native';
import { backgroundWork } from './src/lib/backgroundWork';
import { deviceCaptureStore } from './src/lib/captureDevice';
import { loadLanguage } from './src/lib/language';
import { confirmOnThisPhone } from './src/lib/notifications';
import { tidyThisPhone } from './src/lib/toReviewReminders';
import { runWalletTask, WALLET_NOTIFICATION_TASK } from './src/lib/walletCapture';
import 'expo-router/entry';

if (Platform.OS === 'android')
  AppRegistry.registerHeadlessTask(
    WALLET_NOTIFICATION_TASK,
    () => (data) =>
      backgroundWork(async () => {
        // The notifications it posts speak the app's language.
        await loadLanguage().catch(() => undefined);
        const store = deviceCaptureStore();
        await runWalletTask(data, store, {
          confirm: confirmOnThisPhone(store),
          tidy: tidyThisPhone,
        });
      }),
  );

import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * The native half of capture (modules/wallet-listener, Android only): a notification listener
 * that passes on Google Wallet's notifications to the headless task (walletCapture.ts), and
 * Android's notification access it needs. iPhone, web and Expo Go have no such module: capture is
 * then not offered, and these answer "no access".
 */
interface WalletListenerModule {
  isAccessGranted(): boolean;
  openAccessSettings(): void;
}

const native =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<WalletListenerModule>('WalletListener')
    : null;

/**
 * Whether this phone can capture payments made with Google Wallet (Settings shows the Payments
 * section).
 */
export function walletCaptureSupported(): boolean {
  return native != null;
}

/** Whether Android lets Nislope read notifications (checked afresh each time). */
export async function isAccessGranted(): Promise<boolean> {
  return native?.isAccessGranted() ?? false;
}

/** Opens Android's notification-access page, where Nislope can be allowed. */
export async function openAccessSettings(): Promise<void> {
  native?.openAccessSettings();
}

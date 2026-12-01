import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * The session token from `createMobileSession`. On phones it lives in the Android Keystore /
 * iOS Keychain (SecureStore); the web preview has no keystore, so it uses localStorage there.
 */
const KEY = 'nislope.session';

export async function loadToken(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveToken(token: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (token) globalThis.localStorage?.setItem(KEY, token);
      else globalThis.localStorage?.removeItem(KEY);
    } else if (token) await SecureStore.setItemAsync(KEY, token);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* a token that can't be stored just means signing in again next launch */
  }
}

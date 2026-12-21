import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * A small setting kept on this phone (SecureStore; `localStorage` in the web preview, which has
 * no keystore). Reading never throws: a failed read is "not set".
 */
export async function readPref(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

/** Keeps a setting on this phone; may reject when storage fails. */
export async function writePref(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(key, value);
  else await SecureStore.setItemAsync(key, value);
}

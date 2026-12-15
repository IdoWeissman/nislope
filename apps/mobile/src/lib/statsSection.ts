import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Whether the Spending stats section is open (rules §2 · 05 · Spending stats): one choice on this
 * phone for every trip and both tabs, collapsed until it's known. Storage can fail; then it just
 * stays collapsed.
 */
const KEY = 'nislope.spendingStats';

async function loadOpen(): Promise<boolean> {
  try {
    const stored =
      Platform.OS === 'web'
        ? (globalThis.localStorage?.getItem(KEY) ?? null)
        : await SecureStore.getItemAsync(KEY);
    return stored === 'open';
  } catch {
    return false;
  }
}

async function saveOpen(open: boolean): Promise<void> {
  const value = open ? 'open' : 'closed';
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, value);
  else await SecureStore.setItemAsync(KEY, value);
}

/** `startOpen` (a link's `?stats=open`) opens it without changing the remembered choice. */
export function useStatsOpen(startOpen: boolean): [boolean, () => void] {
  const [open, setOpen] = useState(startOpen);
  const [touched, setTouched] = useState(startOpen);
  useEffect(() => {
    if (touched) return;
    let live = true;
    void loadOpen().then((stored) => {
      if (live) setOpen((now) => now || stored);
    });
    return () => {
      live = false;
    };
  }, [touched]);
  const toggle = useCallback(() => {
    setTouched(true);
    setOpen(!open);
    void saveOpen(!open).catch(() => undefined);
  }, [open]);
  return [open, toggle];
}

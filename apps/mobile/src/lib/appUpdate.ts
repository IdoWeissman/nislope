import { useQuery } from '@apollo/client/react';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { graphql } from '../gql';
import { updateState, type UpdateState } from './versions';

export const AppVersionsDocument = graphql(`
  query AppVersions {
    appVersions {
      latest
      minimum
    }
  }
`);

/** This build's version (`version` in app.config.ts; over-the-air updates keep it). */
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

/** Where the update comes from: this app on Google Play. No store page on other platforms yet. */
export const STORE_URL =
  Platform.OS === 'android'
    ? `https://play.google.com/store/apps/details?id=${Constants.expoConfig?.android?.package ?? 'app.nislope'}`
    : null;

export function openStore() {
  if (STORE_URL) void Linking.openURL(STORE_URL);
}

/**
 * Whether this app is behind what the server announces (apps/mobile/README.md → "Updates").
 * Asked at launch and again whenever the app comes back to the foreground (phones keep apps open
 * for days). A failed or pending answer counts as up to date: never block on a guess.
 */
export function useAppUpdate(): {
  state: UpdateState;
  latest: string | null;
  minimum: string | null;
  recheck: () => void;
  checking: boolean;
} {
  const { data, refetch, loading } = useQuery(AppVersionsDocument, {
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const recheck = useCallback(() => void refetch().catch(() => undefined), [refetch]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') recheck();
    });
    return () => sub.remove();
  }, [recheck]);
  const versions = data?.appVersions;
  return {
    state: updateState(APP_VERSION, versions),
    latest: versions?.latest ?? null,
    minimum: versions?.minimum ?? null,
    recheck,
    checking: loading,
  };
}

/** The latest version whose banner was closed, so it stays closed until a newer one is out. */
const DISMISSED_KEY = 'nislope.updateDismissed';

async function loadDismissed(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(DISMISSED_KEY) ?? null;
    return await SecureStore.getItemAsync(DISMISSED_KEY);
  } catch {
    return null;
  }
}

async function saveDismissed(version: string) {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(DISMISSED_KEY, version);
    else await SecureStore.setItemAsync(DISMISSED_KEY, version);
  } catch {
    /* not saved: the banner comes back next launch */
  }
}

/** The banner's closed state for one announced version. `undefined` until it has been read. */
export function useDismissedUpdate(latest: string | null) {
  const [dismissed, setDismissed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void loadDismissed().then(setDismissed);
  }, []);
  const dismiss = useCallback(() => {
    if (!latest) return;
    setDismissed(latest);
    void saveDismissed(latest);
  }, [latest]);
  return {
    dismissed: dismissed === undefined || (latest !== null && dismissed === latest),
    dismiss,
  };
}

import { useQuery } from '@apollo/client/react';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { graphql } from '../gql';
import { otaRefresher } from './otaRefresh';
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

/**
 * Where the update comes from: this app on Google Play. Android only for now (no App Store
 * listing), so on other platforms there's no banner and the blocking screen has no store button.
 */
export function storeUrl(): string | null {
  if (Platform.OS !== 'android') return null;
  return `https://play.google.com/store/apps/details?id=${Constants.expoConfig?.android?.package ?? 'app.nislope'}`;
}

export function openStore() {
  const url = storeUrl();
  if (url) void Linking.openURL(url);
}

/**
 * Whether this app is behind what the server announces (apps/mobile/README.md → "Updates").
 * Asked at launch, and again whenever the app comes back to the foreground through
 * `useRefreshOnForeground`. A failed or pending answer counts as up to date: never block on a guess.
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
  const versions = data?.appVersions;
  return {
    state: updateState(APP_VERSION, versions),
    latest: versions?.latest ?? null,
    minimum: versions?.minimum ?? null,
    recheck,
    checking: loading,
  };
}

const refreshOta = otaRefresher({ updates: Updates, startedAt: Date.now() });

/**
 * Phones keep apps open for days, so coming back to the foreground asks the server for its versions
 * again and looks for an over-the-air update (at most every 30 minutes, download only). Mounted
 * once, in the root layout.
 */
export function useRefreshOnForeground(recheckVersions: () => void) {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      recheckVersions();
      void refreshOta(Date.now());
    });
    return () => sub.remove();
  }, [recheckVersions]);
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

/** The version whose banner was closed, once it has been read from the phone. */
type Dismissed = { kind: 'loading' } | { kind: 'loaded'; version: string | null };

/**
 * The banner's closed state for one announced version. Counts as closed while still reading, so
 * the banner never flashes up and away.
 */
export function useDismissedUpdate(latest: string | null) {
  const [stored, setStored] = useState<Dismissed>({ kind: 'loading' });
  useEffect(() => {
    void loadDismissed().then((version) => setStored({ kind: 'loaded', version }));
  }, []);
  const dismiss = useCallback(() => {
    if (!latest) return;
    setStored({ kind: 'loaded', version: latest });
    void saveDismissed(latest);
  }, [latest]);
  return {
    dismissed: stored.kind === 'loading' || (latest !== null && stored.version === latest),
    dismiss,
  };
}

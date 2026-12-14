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
      whatsNew
    }
  }
`);

export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

export function playStoreUrl(): string | null {
  if (Platform.OS !== 'android') return null;
  return `https://play.google.com/store/apps/details?id=${Constants.expoConfig?.android?.package ?? 'app.nislope'}`;
}

export async function openStore(): Promise<boolean> {
  const url = playStoreUrl();
  if (!url) return false;
  return Linking.openURL(url).then(
    () => true,
    () => false,
  );
}

export function useAppUpdate(): {
  state: UpdateState;
  latest: string | null;
  minimum: string | null;
  whatsNew: string[];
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
    whatsNew: versions?.whatsNew ?? [],
    recheck,
    checking: loading,
  };
}

const refreshOta = otaRefresher({ updates: Updates, launchCheckedAt: Date.now() });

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

const DISMISSED_KEY = 'nislope.updateDismissed';

async function loadDismissed(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(DISMISSED_KEY) ?? null;
    return await SecureStore.getItemAsync(DISMISSED_KEY);
  } catch {
    return null;
  }
}

async function saveDismissed(version: string): Promise<void> {
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(DISMISSED_KEY, version);
  else await SecureStore.setItemAsync(DISMISSED_KEY, version);
}

type Dismissed = { kind: 'loading' } | { kind: 'loaded'; version: string | null };

export function useDismissedUpdate(latest: string | null) {
  const [stored, setStored] = useState<Dismissed>({ kind: 'loading' });
  useEffect(() => {
    void loadDismissed().then((version) => setStored({ kind: 'loaded', version }));
  }, []);
  const dismiss = useCallback(() => {
    if (!latest) return;
    setStored({ kind: 'loaded', version: latest });
    void saveDismissed(latest).catch(() => undefined);
  }, [latest]);
  return {
    hidden: stored.kind === 'loading' || (latest !== null && stored.version === latest),
    dismiss,
  };
}

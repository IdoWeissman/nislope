import { useQuery, useReactiveVar } from '@apollo/client/react';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { graphql } from '../gql';
import { readPref, writePref } from './devicePrefs';
import { otaRefresher } from './otaRefresh';
import { checkPlay, playBuildVar } from './playUpdates';
import { isOlder, updateState, type UpdateState } from './versions';

export const AppVersionsDocument = graphql(`
  query AppVersions($current: String!) {
    appVersions {
      latest
      minimum
      whatsNew
      whatsNewAfter(version: $current)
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
  /** The newer version's name, or null when only Google Play knows of it (it gives no name). */
  latest: string | null;
  /** Which update this is, for remembering Not now. */
  updateId: string | null;
  minimum: string | null;
  whatsNew: string[];
  recheck: () => void;
  checking: boolean;
  /** The server has answered, or can't: what's new is as complete as it gets. */
  settled: boolean;
} {
  const { data, refetch, loading } = useQuery(AppVersionsDocument, {
    variables: { current: APP_VERSION },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const playBuild = useReactiveVar(playBuildVar);
  const recheck = useCallback(() => {
    void refetch().catch(() => undefined);
    void checkPlay();
  }, [refetch]);
  const versions = data?.appVersions;
  const announced = versions?.latest;
  const latest = announced && isOlder(APP_VERSION, announced) ? announced : null;
  return {
    state: updateState(APP_VERSION, versions, playBuild),
    latest,
    updateId: playBuild === null ? latest : `play:${playBuild}`,
    minimum: versions?.minimum ?? null,
    whatsNew: (latest ? versions?.whatsNew : versions?.whatsNewAfter) ?? [],
    recheck,
    checking: loading,
    settled: !loading || data !== undefined,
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

const loadDismissed = () => readPref(DISMISSED_KEY);
const saveDismissed = (updateId: string) => writePref(DISMISSED_KEY, updateId);

type Dismissed = { kind: 'loading' } | { kind: 'loaded'; updateId: string | null };

export function useDismissedUpdate(updateId: string | null) {
  const [stored, setStored] = useState<Dismissed>({ kind: 'loading' });
  useEffect(() => {
    void loadDismissed().then((id) => setStored({ kind: 'loaded', updateId: id }));
  }, []);
  const dismiss = useCallback(() => {
    if (!updateId) return;
    setStored({ kind: 'loaded', updateId });
    void saveDismissed(updateId).catch(() => undefined);
  }, [updateId]);
  return {
    hidden: stored.kind === 'loading' || (updateId !== null && stored.updateId === updateId),
    dismiss,
  };
}

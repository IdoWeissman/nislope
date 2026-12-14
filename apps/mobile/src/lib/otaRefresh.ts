/** How often coming back to the app may look for an over-the-air update. */
export const OTA_CHECK_INTERVAL_MS = 30 * 60 * 1000;

/** The slice of expo-updates this needs; `expo-updates` itself satisfies it (src/lib/appUpdate.ts). */
type Updater = {
  isEnabled: boolean;
  checkForUpdateAsync: () => Promise<{ isAvailable: boolean }>;
  fetchUpdateAsync: () => Promise<unknown>;
};

/**
 * Looks for an over-the-air update when the app comes back to the foreground, at most once per
 * `OTA_CHECK_INTERVAL_MS` (apps/mobile/README.md → "Updates"). A found update only downloads: it
 * runs from the next cold start, so the app never reloads in the middle of use. The launch itself
 * already checks (`checkAutomatically: 'ON_LOAD'`), so the clock starts at `startedAt`.
 */
export function otaRefresher({ updates, startedAt }: { updates: Updater; startedAt: number }) {
  let lastCheckedAt = startedAt;
  return async function refresh(now: number) {
    if (!updates.isEnabled || now - lastCheckedAt < OTA_CHECK_INTERVAL_MS) return;
    lastCheckedAt = now;
    try {
      const result = await updates.checkForUpdateAsync();
      if (result.isAvailable) await updates.fetchUpdateAsync();
    } catch {
      /* offline or the update server is down: the next launch tries again */
    }
  };
}

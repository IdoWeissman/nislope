export const OTA_CHECK_INTERVAL_MS = 30 * 60 * 1000;

type Updater = {
  isEnabled: boolean;
  checkForUpdateAsync: () => Promise<{ isAvailable: boolean }>;
  fetchUpdateAsync: () => Promise<unknown>;
};

export function otaRefresher({
  updates,
  launchCheckedAt,
}: {
  updates: Updater;
  launchCheckedAt: number;
}) {
  let lastCheckedAt = launchCheckedAt;
  return async function refresh(now: number) {
    if (!updates.isEnabled || now - lastCheckedAt < OTA_CHECK_INTERVAL_MS) return;
    lastCheckedAt = now;
    const result = await updates.checkForUpdateAsync().catch(() => null);
    if (result?.isAvailable) await updates.fetchUpdateAsync().catch(() => undefined);
  };
}

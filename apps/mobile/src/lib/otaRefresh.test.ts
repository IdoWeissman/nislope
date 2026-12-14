import { describe, expect, it, vi } from 'vitest';
import { OTA_CHECK_INTERVAL_MS, otaRefresher } from './otaRefresh';

const updater = (isAvailable: boolean, isEnabled = true) => ({
  isEnabled,
  checkForUpdateAsync: vi.fn(async () => ({ isAvailable })),
  fetchUpdateAsync: vi.fn(async () => undefined),
});

describe('otaRefresher', () => {
  it('waits 30 minutes after launch before checking', async () => {
    const u = updater(true);
    const refresh = otaRefresher({ updates: u, launchCheckedAt: 0 });
    await refresh(OTA_CHECK_INTERVAL_MS - 1);
    expect(u.checkForUpdateAsync).not.toHaveBeenCalled();
    await refresh(OTA_CHECK_INTERVAL_MS);
    expect(u.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    expect(u.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it('checks at most once per interval', async () => {
    const u = updater(false);
    const refresh = otaRefresher({ updates: u, launchCheckedAt: 0 });
    await refresh(OTA_CHECK_INTERVAL_MS);
    await refresh(OTA_CHECK_INTERVAL_MS + 1000);
    expect(u.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    await refresh(2 * OTA_CHECK_INTERVAL_MS);
    expect(u.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  it('only downloads when an update is available', async () => {
    const u = updater(false);
    await otaRefresher({ updates: u, launchCheckedAt: 0 })(OTA_CHECK_INTERVAL_MS);
    expect(u.fetchUpdateAsync).not.toHaveBeenCalled();
  });

  it('does nothing when updates are off (development, CI emulator build)', async () => {
    const u = updater(true, false);
    await otaRefresher({ updates: u, launchCheckedAt: 0 })(OTA_CHECK_INTERVAL_MS);
    expect(u.checkForUpdateAsync).not.toHaveBeenCalled();
  });

  it('swallows a failed check', async () => {
    const u = updater(true);
    u.checkForUpdateAsync.mockRejectedValueOnce(new Error('offline'));
    await expect(
      otaRefresher({ updates: u, launchCheckedAt: 0 })(OTA_CHECK_INTERVAL_MS),
    ).resolves.toBeUndefined();
  });
});

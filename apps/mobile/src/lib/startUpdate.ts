import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';

/** If the restart never comes, the app opens as it is. */
const GIVE_UP_MS = 5000;

/**
 * Starts a downloaded update when the app is opened again. Closing Ogdan doesn't always end it:
 * while Android keeps it running to read Google Wallet's notifications, swiping it away only takes
 * the screens down, and the next open would draw them from the old JavaScript for days. So an
 * update already waiting when the screens first draw restarts the JavaScript.
 *
 * One that arrives while the app is open waits for the next open: nothing reloads under anyone.
 * Opened from a notification, the app skips it: a restart would forget which one was tapped.
 *
 * Returns true while restarting. Draw nothing then, not even the share provider: reading what was
 * shared to Ogdan uses it up.
 */
export function useStartUpdate(): boolean {
  const { isUpdatePending } = Updates.useUpdates();
  const [starting, setStarting] = useState(
    () => isUpdatePending && Notifications.getLastNotificationResponse() === null,
  );
  useEffect(() => {
    if (!starting) return;
    const giveUp = () => setStarting(false);
    const timer = setTimeout(giveUp, GIVE_UP_MS);
    Updates.reloadAsync().catch(giveUp);
    return () => clearTimeout(timer);
  }, [starting]);
  return starting;
}

import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { isBackgroundWorkRunning } from './backgroundWork';
import { CONFIRM_ACTIONS } from './confirmations';

/** A tapped notification can reach a running app just after its screens first draw. */
const TAP_WAIT_MS = 500;
/** If the restart never comes, the app opens as it is. */
const GIVE_UP_MS = 5000;

/** Whether a tapped notification opened the app (its other buttons are answered in the background). */
function openedByTap() {
  const action = Notifications.getLastNotificationResponse()?.actionIdentifier;
  return action === Notifications.DEFAULT_ACTION_IDENTIFIER || action === CONFIRM_ACTIONS.change;
}

/** A restart now would lose nothing: no tap to follow and no payment being filed. */
const canRestart = () => !openedByTap() && !isBackgroundWorkRunning();

/**
 * Starts a downloaded update when the app is opened again. Closing Ogdan doesn't always end it:
 * while Android keeps it running to read Google Wallet's notifications, swiping it away only takes
 * the screens down, and the next open would draw them from the old JavaScript for days. So an
 * update already waiting when the screens first draw restarts the JavaScript.
 *
 * One that arrives while the app is open waits for the next open: nothing reloads under anyone.
 * So does one with another check or download still going, since the restart would queue behind it.
 *
 * Returns true while restarting. Draw nothing then, not even the share provider: reading what was
 * shared to Ogdan uses it up.
 */
export function useStartUpdate(): boolean {
  const updates = Updates.useUpdates();
  const [starting, setStarting] = useState(
    () =>
      updates.isUpdatePending &&
      !updates.isStartupProcedureRunning &&
      !updates.isChecking &&
      !updates.isDownloading &&
      canRestart(),
  );
  useEffect(() => {
    if (!starting) return;
    const openAsItIs = () => setStarting(false);
    let timer = setTimeout(() => {
      if (!canRestart()) return openAsItIs();
      timer = setTimeout(openAsItIs, GIVE_UP_MS);
      Updates.reloadAsync().catch(openAsItIs);
    }, TAP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [starting]);
  return starting;
}

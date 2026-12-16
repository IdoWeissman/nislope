import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import type { CaptureSettings } from '../lib/capturedPayments';
import { useCaptureStore } from '../lib/captureStore';
import { askNotificationPermission } from '../lib/notifications';
import { isAccessGranted, openAccessSettings } from '../lib/walletListener';
import { colors, space } from '../theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { ErrorBlock } from './States';
import { SwitchRow } from './Switch';
import { Text } from './Text';
import { useToast } from './Toast';

/** The prominent disclosure Google Play asks for before the notification-access request. */
export const WALLET_DISCLOSURE =
  "Nislope reads only Google Wallet's payment notifications, keeps them on this phone, and sends nothing until you file one.";

type State =
  | { status: 'loading' }
  | { status: 'error' }
  /**
   * `wanted`: this phone's switch; `granted`: Android's notification access; `autoConfirm`: this
   * phone's "Confirm each payment automatically".
   */
  | { status: 'ready'; wanted: boolean; granted: boolean; autoConfirm: boolean };

/**
 * "Add payments from Google Wallet" (rules M1–M4 · App settings · Payments): on only while this
 * phone wants capture and Android grants notification access, checked afresh whenever Settings is
 * focused or Nislope comes back to the front (e.g. from Android's access page). Turning it on
 * explains first, then opens the access page. Under it, "Confirm each payment automatically"
 * (auto-confirm), usable only while capture is on.
 */
export function WalletCaptureSetting() {
  const store = useCaptureStore();
  const toast = useToast();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [disclosing, setDisclosing] = useState(false);

  const check = useCallback(async () => {
    try {
      const [settings, granted] = await Promise.all([store.settings(), isAccessGranted()]);
      setState({
        status: 'ready',
        wanted: settings.walletCapture,
        granted,
        autoConfirm: settings.autoConfirm,
      });
      return granted;
    } catch {
      setState({ status: 'error' });
      return false;
    }
  }, [store]);

  useFocusEffect(
    useCallback(() => {
      void check();
    }, [check]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void check();
    });
    return () => sub.remove();
  }, [check]);

  /** Saves this phone's choice; false (and says so) when the phone couldn't keep it. */
  const save = async (change: Partial<CaptureSettings>) => {
    try {
      await store.saveSettings(change);
      return true;
    } catch {
      toast("Couldn't change this on the phone. Please try again.", 'error');
      return false;
    }
  };

  const turnOff = async () => {
    await save({ walletCapture: false });
    await check();
  };

  const setAutoConfirm = async (autoConfirm: boolean) => {
    await save({ autoConfirm });
    await check();
  };

  const turnOn = async () => {
    setDisclosing(false);
    if (!(await save({ walletCapture: true }))) return;
    // The confirmation right after paying is a notification: ask to show them while turning on.
    await askNotificationPermission();
    if (!(await check())) await openAccessSettings();
  };

  if (state.status === 'error')
    return (
      <ErrorBlock
        message="We couldn't read this phone's payment settings."
        onRetry={() => void check()}
      />
    );

  const ready = state.status === 'ready';
  const on = ready && state.wanted && state.granted;
  const description = !ready
    ? 'Checking this phone…'
    : state.wanted && !state.granted
      ? 'Notification access is missing, so nothing is captured. Turn this on to allow it.'
      : on
        ? 'Payments you make during a trip wait in To review on its Mine tab.'
        : 'Captures the payments you make with Google Wallet during a trip.';
  const autoOn = on && state.autoConfirm;
  const autoDescription = !on
    ? 'Turn on Add payments from Google Wallet first.'
    : autoOn
      ? 'Payments are added straight away as suggested, with Undo. Unclear ones wait in To review.'
      : 'Adds each payment as suggested, without asking. You can undo or change it.';

  return (
    <>
      <SwitchRow
        first
        title="Add payments from Google Wallet"
        description={description}
        value={on}
        disabled={!ready}
        testID="wallet-capture"
        onChange={(next) => (next ? setDisclosing(true) : void turnOff())}
      />
      <SwitchRow
        title="Confirm each payment automatically"
        description={autoDescription}
        value={autoOn}
        disabled={!on}
        testID="auto-confirm"
        onChange={(next) => void setAutoConfirm(next)}
      />
      {disclosing && (
        <Sheet
          title="Add payments from Google Wallet"
          onClose={() => setDisclosing(false)}
          footer={
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button
                variant="secondary"
                label="Not now"
                onPress={() => setDisclosing(false)}
                style={{ flex: 1 }}
              />
              <Button
                label="Continue"
                testID="wallet-capture-continue"
                onPress={() => void turnOn()}
                style={{ flex: 1 }}
              />
            </View>
          }
        >
          <Text>{WALLET_DISCLOSURE}</Text>
          <Text color={colors.inkSecondary}>
            Next, Android asks you to let Nislope read notifications. You can turn this off here at
            any time.
          </Text>
        </Sheet>
      )}
    </>
  );
}

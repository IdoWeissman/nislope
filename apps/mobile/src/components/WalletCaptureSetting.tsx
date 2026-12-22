import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import type { CaptureSettings } from '../lib/capturedPayments';
import { useCaptureStore } from '../lib/captureStore';
import { useMessages } from '../lib/language';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { askNotificationPermission } from '../lib/notifications';
import { isAccessGranted, openAccessSettings, walletCaptureSupported } from '../lib/walletListener';
import { colors, space } from '../theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { ErrorBlock } from './States';
import { SwitchRow } from './Switch';
import { Text } from './Text';
import { useToast } from './Toast';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  /**
   * `wanted`: this phone's switch; `granted`: Android's notification access; `autoConfirm`: this
   * phone's "Add payments without asking"; `offerDismissed`: "Not now" on Mine's offer.
   */
  | {
      status: 'ready';
      wanted: boolean;
      granted: boolean;
      autoConfirm: boolean;
      offerDismissed: boolean;
    };

/**
 * This phone's Google Wallet capture, for Settings · Payments and the Mine tab's offer to turn it
 * on (one way to turn it on, so both explain the same): on only while this phone wants capture and
 * Android grants notification access, checked afresh whenever the screen is focused or Nislope
 * comes back to the front (e.g. from Android's access page). `disclose` opens the disclosure sheet
 * (`WalletDisclosure`), whose Continue saves the choice, asks to show notifications and opens
 * Android's access page when access is missing. Nothing is checked where capture can't work.
 */
export function useWalletCapture() {
  const store = useCaptureStore();
  const toast = useToast();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [disclosing, setDisclosing] = useState(false);

  const check = useCallback(async () => {
    if (!walletCaptureSupported()) return false;
    try {
      const [settings, granted] = await Promise.all([store.settings(), isAccessGranted()]);
      setState({
        status: 'ready',
        wanted: settings.walletCapture,
        granted,
        autoConfirm: settings.autoConfirm,
        offerDismissed: settings.offerDismissed,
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
      toast(messagesFor().wallet.saveFailed, 'error');
      return false;
    }
  };

  const ready = state.status === 'ready';
  return {
    state,
    check,
    /** Capture runs: this phone wants it and Android grants access. */
    on: ready && state.wanted && state.granted,
    disclosing,
    disclose: () => setDisclosing(true),
    closeDisclosure: () => setDisclosing(false),
    turnOn: async () => {
      setDisclosing(false);
      if (!(await save({ walletCapture: true }))) return;
      // The confirmation right after paying is a notification: ask to show them while turning on.
      await askNotificationPermission();
      if (!(await check())) await openAccessSettings();
    },
    /** Capture is wanted but Android's access was removed: straight to its access page. */
    allowAccess: async () => {
      await openAccessSettings();
    },
    turnOff: async () => {
      await save({ walletCapture: false });
      await check();
    },
    setAutoConfirm: async (autoConfirm: boolean) => {
      await save({ autoConfirm });
      await check();
    },
    /** "Not now" on Mine's offer: never shown again on this phone. */
    dismissOffer: async () => {
      await save({ offerDismissed: true });
      await check();
    },
  };
}

export type WalletCapture = ReturnType<typeof useWalletCapture>;

/**
 * The disclosure before turning capture on (Google Play's prominent disclosure), from Settings and
 * from Mine's offer alike: **Not now** beside **Continue**.
 */
export function WalletDisclosure({ capture }: { capture: WalletCapture }) {
  const w = useMessages().wallet;
  if (!capture.disclosing) return null;
  return (
    <Sheet
      title={w.captureTitle}
      onClose={capture.closeDisclosure}
      footer={
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button
            variant="secondary"
            label={w.notNow}
            onPress={capture.closeDisclosure}
            style={{ flex: 1 }}
          />
          <Button
            label={w.continue}
            testID="wallet-capture-continue"
            onPress={() => void capture.turnOn()}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {/* The prominent disclosure Google Play asks for before the notification-access request. */}
      <Text>{w.disclosure}</Text>
      <Text color={colors.inkSecondary}>{w.disclosureNext}</Text>
    </Sheet>
  );
}

/**
 * "Add payments from Google Wallet" (rules M1–M4 · App settings · Payments), with the disclosure
 * before turning it on. Under it, "Add payments without asking" (auto-confirm), usable only
 * while capture is on.
 */
export function WalletCaptureSetting() {
  const capture = useWalletCapture();
  const { state, on } = capture;
  const w = useMessages().wallet;

  if (state.status === 'error')
    return <ErrorBlock message={w.settingsReadFailed} onRetry={() => void capture.check()} />;

  const ready = state.status === 'ready';
  const description = !ready
    ? w.checking
    : state.wanted && !state.granted
      ? w.accessMissing
      : on
        ? w.captureOn
        : w.captureOff;
  const autoOn = on && ready && state.autoConfirm;
  const autoDescription = !on ? w.autoDisabled : autoOn ? w.autoOn : w.autoOff;

  return (
    <>
      <SwitchRow
        first
        title={w.captureTitle}
        description={description}
        value={on}
        disabled={!ready}
        testID="wallet-capture"
        onChange={(next) => (next ? capture.disclose() : void capture.turnOff())}
      />
      <SwitchRow
        title={w.autoTitle}
        description={autoDescription}
        value={autoOn}
        disabled={!on}
        testID="auto-confirm"
        onChange={(next) => void capture.setAutoConfirm(next)}
      />
      <WalletDisclosure capture={capture} />
    </>
  );
}

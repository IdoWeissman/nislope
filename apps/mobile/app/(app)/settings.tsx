import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/Button';
import { ChevronLeftIcon, ChevronRightIcon } from '../../src/components/Icons';
import { PickerField } from '../../src/components/PickerField';
import { ErrorBlock, Skeleton } from '../../src/components/States';
import { Text } from '../../src/components/Text';
import { TextField } from '../../src/components/TextField';
import { useToast } from '../../src/components/Toast';
import { WalletCaptureSetting } from '../../src/components/WalletCaptureSetting';
import { graphql } from '../../src/gql';
import type { SettingsScreenQuery } from '../../src/gql/graphql';
import { WEB_URL } from '../../src/lib/config';
import { messageFromError } from '../../src/lib/errors';
import { captureContextOf, CaptureTripsDocument } from '../../src/lib/captureContext';
import { amountOf } from '../../src/lib/capturedPayments';
import { useCaptureStore } from '../../src/lib/captureStore';
import { canSimulatePayments } from '../../src/lib/devTools';
import { onWalletNotification, simulatedPosting } from '../../src/lib/walletCapture';
import { walletCaptureSupported } from '../../src/lib/walletListener';
import { askNotificationPermission, confirmOnThisPhone } from '../../src/lib/notifications';
import { currencyOptions } from '../../src/lib/shared';
import { colors, radius, space, TOUCH } from '../../src/theme/tokens';
import { useMessages, applyLanguage, deviceLocale } from '../../src/lib/language';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { LANGUAGE_NAMES } from '../../../web/src/lib/i18n/languages';

export const SettingsScreenDocument = graphql(`
  query SettingsScreen {
    me {
      id
      name
      email
      signInMethods
      homeCurrency
      language
    }
  }
`);

const SaveSettingsDocument = graphql(`
  mutation SaveSettings($input: UpdateProfileInput!) {
    updateProfile(input: $input) {
      id
      name
      homeCurrency
      language
    }
  }
`);

type Me = NonNullable<SettingsScreenQuery['me']>;

const NONE = 'NONE';
/** The shared Demo account (GLOSSARY): anyone can use it, so its name stays as seeded. */
const isDemo = (email: string) => email.trim().toLowerCase() === 'demo@nislope.app';

/** What the form edits; a new setting is one more field here and on the input. */
interface Draft {
  name: string;
  homeCurrency: string;
  /** EN, HE or NONE to follow the phone. */
  language: string;
}

const draftOf = (me: Me): Draft => ({
  name: me.name,
  homeCurrency: me.homeCurrency ?? NONE,
  language: me.language ?? NONE,
});

function Section({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={{ gap: 2 }}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          {line}
        </Text>
      </View>
      {children}
    </View>
  );
}

function Row({
  title,
  detail,
  danger,
  link,
  onPress,
}: {
  title: string;
  detail: string;
  danger?: boolean;
  link?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={link ? 'link' : 'button'}
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="strong" color={danger ? colors.negativeInk : colors.ink}>
          {title}
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          {detail}
        </Text>
      </View>
      <ChevronRightIcon size={18} color={colors.inkMuted} />
    </Pressable>
  );
}

function SettingsForm({ me }: { me: Me }) {
  const client = useApolloClient();
  const toast = useToast();
  const [saved, setSaved] = useState<Draft>(() => draftOf(me));
  const [draft, setDraft] = useState<Draft>(saved);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [save, { loading }] = useMutation(SaveSettingsDocument);
  const t = useMessages();
  const s = t.settings;
  const demo = isDemo(me.email);
  const dirty =
    draft.name.trim() !== saved.name ||
    draft.homeCurrency !== saved.homeCurrency ||
    draft.language !== saved.language;
  const currencies = [
    { value: NONE, label: s.noCurrency },
    ...currencyOptions(me.homeCurrency ?? undefined),
  ];
  const languages = [
    { value: NONE, label: s.languageDevicePhone(LANGUAGE_NAMES[deviceLocale()]) },
    { value: 'EN', label: LANGUAGE_NAMES.en },
    { value: 'HE', label: LANGUAGE_NAMES.he },
  ];

  async function run() {
    const name = draft.name.trim();
    if (!name) {
      setNameError(s.enterName);
      return;
    }
    setNameError(null);
    setError(null);
    const homeCurrency = draft.homeCurrency === NONE ? null : draft.homeCurrency;
    const language = draft.language === 'EN' || draft.language === 'HE' ? draft.language : null;
    try {
      const res = await save({
        variables: { input: { ...(demo ? {} : { name }), homeCurrency, language } },
      });
      const user = res.data?.updateProfile;
      if (!user) return;
      if (draft.homeCurrency !== saved.homeCurrency) {
        // Trip screens in the cache show amounts in the old currency: load them afresh.
        client.cache.evict({ id: 'ROOT_QUERY', fieldName: 'trip' });
        client.cache.gc();
      }
      const next = {
        name: user.name,
        homeCurrency: user.homeCurrency ?? NONE,
        language: user.language ?? NONE,
      };
      setSaved(next);
      setDraft(next);
      // Switches the strings now; a switch between left-to-right and Hebrew restarts the app.
      await applyLanguage(user.language ?? null);
      toast(messagesFor().settings.saved);
    } catch (err) {
      setError(messageFromError(err, s.saveFailed));
    }
  }

  return (
    <>
      <Section title={s.profile} line={s.profileBody}>
        <TextField
          label={s.name}
          value={draft.name}
          maxLength={60}
          autoComplete="name"
          editable={!demo}
          onChangeText={(v) => {
            setDraft((d) => ({ ...d, name: v }));
            setNameError(null);
          }}
          error={nameError}
          style={demo ? { backgroundColor: colors.surfaceMuted } : undefined}
        />
        {!nameError && (
          <Text variant="meta" color={colors.inkMuted}>
            {demo ? s.demoName : s.nameHint}
          </Text>
        )}
        <View style={{ gap: 2 }}>
          <Text variant="strong">{s.email}</Text>
          <Text>{me.email}</Text>
          <Text variant="meta" color={colors.inkMuted}>
            {s.signsInWith(t.common.either(me.signInMethods.map((m) => s.methods[m])))}
          </Text>
        </View>
      </Section>

      <Section title={s.preferences} line={s.preferencesBodyPhone}>
        <PickerField
          label={s.yourCurrency}
          value={draft.homeCurrency}
          options={currencies}
          sheetTitle={s.yourCurrency}
          onChange={(v) => setDraft((d) => ({ ...d, homeCurrency: v }))}
          hint={s.currencyHint}
        />
        <PickerField
          label={s.language}
          value={draft.language}
          options={languages}
          sheetTitle={s.language}
          onChange={(v) => setDraft((d) => ({ ...d, language: v }))}
          hint={s.languageHintPhone}
        />
      </Section>

      {error && (
        <Text color={colors.negativeInk} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Button
        label={loading ? t.common.saving : s.saveChanges}
        busy={loading}
        disabled={!dirty}
        onPress={() => void run()}
      />
      {dirty && !loading && (
        <Button
          variant="secondary"
          label={s.undo}
          onPress={() => {
            setDraft(saved);
            setNameError(null);
            setError(null);
          }}
        />
      )}
    </>
  );
}

/**
 * Development builds only (rules M1–M4 · App settings): feeds a made-up payment made with Google
 * Wallet through the same way in as real ones (onWalletNotification: only while "Add payments
 * from Google Wallet" is on), into the trip's To review, and posts the
 * confirmation notification for it (after asking to show notifications, as turning capture on does).
 * With auto-confirm on it is filed straight away and the notice says "Added …" with Undo and Change.
 */
function DeveloperSection() {
  const store = useCaptureStore();
  const client = useApolloClient();
  const toast = useToast();
  const w = useMessages().wallet;
  const [busy, setBusy] = useState(false);
  const simulate = async () => {
    setBusy(true);
    try {
      // The trips as they are now (a trip made a minute ago included); offline, the phone's copy.
      const fresh = await client
        .query({ query: CaptureTripsDocument, fetchPolicy: 'network-only' })
        .catch(() => null);
      if (fresh?.data)
        await store.saveContext({ ...captureContextOf(fresh.data), refreshed: true });
      // As turning capture on does: ask to show notifications, so the confirmation can appear.
      await askNotificationPermission();
      // The same way in as a real one: the switch, the reading, and auto-confirm if it's on.
      const placed = await onWalletNotification(
        simulatedPosting(),
        store,
        confirmOnThisPhone(store, client),
      );
      if (!placed) toast(w.simulateOff);
      else if (placed.kind === 'ignore') toast(w.simulateNoTrip);
      else if (placed.kind === 'askTrip') toast(w.simulateOverlap);
      else {
        const paid = w.paidAt(amountOf(placed), placed.suggestion.description);
        if (placed.filed) {
          toast(w.simulateAdded(paid));
          void client.refetchQueries({ include: 'active' });
        } else toast(w.simulateCaptured(paid));
      }
    } catch {
      toast(w.simulateFailed, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title={w.developerTitle} line={w.developerLine}>
      <Button
        variant="secondary"
        label={w.simulate}
        testID="simulate-payment"
        busy={busy}
        onPress={() => void simulate()}
      />
    </Section>
  );
}

/**
 * Settings (rules M1–M4 · App settings, §2 · 19): on Android this phone's Payments switches
 * (instant) first, then your name and your currency, saved together, then account links. Opened from the gear in the Your trips header.
 */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { data, loading, error, refetch } = useQuery(SettingsScreenDocument);
  const [refreshing, setRefreshing] = useState(false);
  const me = data?.me;
  const t = useMessages();
  const s = t.settings;

  const refresh = async () => {
    setRefreshing(true);
    await refetch().catch(() => undefined);
    setRefreshing(false);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.head, { paddingTop: insets.top + space.xs }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.backToTrips}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.back}
        >
          <ChevronLeftIcon size={22} color={colors.surface} />
          <Text variant="strong" color={colors.surface}>
            {s.yourTrips}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={{ gap: 4 }}>
          <Text variant="headline" accessibilityRole="header">
            {s.title}
          </Text>
          <Text color={colors.inkSecondary}>
            {walletCaptureSupported() ? t.wallet.settingsSubtitle : s.subtitle}
          </Text>
        </View>

        {loading && !data && (
          <>
            <Skeleton style={{ height: 260, borderRadius: radius.card }} />
            <Skeleton style={{ height: 150, borderRadius: radius.card }} />
          </>
        )}
        {error && !me && (
          <ErrorBlock
            message={s.loadFailed}
            onRetry={() => void refetch().catch(() => undefined)}
          />
        )}
        {/* Instant switches first, so they never sit under the profile's Save changes. */}
        {me && walletCaptureSupported() && (
          <Section title={t.wallet.paymentsTitle} line={t.wallet.paymentsLine}>
            <WalletCaptureSetting />
          </Section>
        )}
        {me && <SettingsForm key={me.id} me={me} />}

        {me && (
          <Section title={s.account} line={s.accountBodyPhone}>
            <View style={styles.rows}>
              <Row
                title={s.privacy}
                detail={s.privacyDetail}
                link
                onPress={() => void Linking.openURL(`${WEB_URL}/privacy`)}
              />
              <View style={styles.hairline} />
              <Row
                title={s.deleteAccount}
                detail={s.deleteDetail}
                danger
                onPress={() => router.push('/delete-account')}
              />
            </View>
          </Section>
        )}
        {me && canSimulatePayments() && <DeveloperSection />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  head: { backgroundColor: colors.sign, paddingHorizontal: space.s, paddingBottom: space.xs },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  content: { padding: space.m, paddingTop: space.l, gap: space.m },
  card: {
    gap: space.m,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rows: {
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  hairline: { height: 1, backgroundColor: colors.border },
});

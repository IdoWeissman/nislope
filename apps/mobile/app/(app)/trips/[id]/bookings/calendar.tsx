import { useMutation, useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { Button } from '../../../../../src/components/Button';
import { ChevronLeftIcon, ExternalIcon, ShareIcon } from '../../../../../src/components/Icons';
import { ConfirmSheet } from '../../../../../src/components/Sheet';
import { ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { SwitchRow } from '../../../../../src/components/Switch';
import { Text } from '../../../../../src/components/Text';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import type { ReminderPreferencesInput } from '../../../../../src/gql/graphql';
import { messageFromError } from '../../../../../src/lib/errors';
import { useTrip } from '../../../../../src/lib/trip';
import { useMessages } from '../../../../../src/lib/language';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

export const CalendarSettingsDocument = graphql(`
  query AppCalendarSettings($id: ID!) {
    trip(id: $id) {
      id
      calendarUrl
      myReminderPreferences {
        checkIn
        leaveForAirport
        checkOut
        startingSoon
        email
      }
    }
  }
`);

export const UpdateRemindersDocument = graphql(`
  mutation AppUpdateReminderPreferences($tripId: ID!, $input: ReminderPreferencesInput!) {
    updateReminderPreferences(tripId: $tripId, input: $input) {
      checkIn
      leaveForAirport
      checkOut
      startingSoon
      email
    }
  }
`);

const ResetCalendarDocument = graphql(`
  mutation AppResetCalendarLink($tripId: ID!) {
    resetCalendarLink(tripId: $tripId)
  }
`);

type PrefKey = keyof Required<ReminderPreferencesInput>;

/** The web's list (CalendarDialog), word for word: titles and timings come from the catalog. */
const REMINDER_KEYS: PrefKey[] = [
  'checkIn',
  'leaveForAirport',
  'checkOut',
  'startingSoon',
  'email',
];

/** The calendar apps a subscription link opens in, for this phone. */
function calendarApps(url: string, tripName: string) {
  const webcal = url.replace(/^https?:/, 'webcal:');
  return [
    {
      label: 'Google Calendar',
      href: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    },
    ...(Platform.OS === 'ios' ? [{ label: 'Apple Calendar', href: webcal }] : []),
    {
      label: 'Outlook',
      href: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent(tripName)}`,
    },
  ];
}

/**
 * Calendar & reminders on the phone (rules §2 · 12 and M1–M4 · App calendar and reminders): a
 * stack screen over Bookings. Subscribe to the trip in a calendar app, share the private link, and
 * switch each kind of reminder on or off. Switches apply at once, like the web's.
 */
export default function CalendarScreen() {
  const { trip, isOwner } = useTrip();
  const msgs = useMessages();
  const t = msgs.bookings.calendar;
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(CalendarSettingsDocument, {
    variables: { id: trip.id },
  });
  const [update] = useMutation(UpdateRemindersDocument);
  const [reset, { loading: resetting }] = useMutation(ResetCalendarDocument);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const url = data?.trip?.calendarUrl ?? '';
  const webcal = url.replace(/^https?:/, 'webcal:');
  const prefs = data?.trip?.myReminderPreferences;

  const refresh = async () => {
    setRefreshing(true);
    await refetch().catch(() => undefined);
    setRefreshing(false);
  };

  function toggle(key: PrefKey, value: boolean) {
    if (!prefs) return;
    const next = { ...prefs, [key]: value };
    void update({
      variables: { tripId: trip.id, input: { [key]: value } },
      optimisticResponse: {
        __typename: 'Mutation',
        updateReminderPreferences: { ...next, __typename: 'ReminderPreferences' },
      },
      update: (cache, { data: d }) => {
        if (!d) return;
        cache.modify({
          id: cache.identify({ __typename: 'Trip', id: trip.id }),
          // Overview and the booking's Reminders read the new list next time they show.
          fields: {
            myReminderPreferences: () => d.updateReminderPreferences,
            reminders: (_value, { DELETE }) => DELETE,
          },
        });
      },
    }).catch((err: unknown) => toast(messageFromError(err, t.toggleFailed), 'error'));
  }

  async function share() {
    try {
      await Share.share({ message: webcal, url: webcal });
    } catch {
      toast(t.shareUnavailable, 'error');
    }
  }

  async function open(href: string) {
    try {
      await Linking.openURL(href);
    } catch {
      toast(t.openAppFailed, 'error');
    }
  }

  async function runReset() {
    setResetError(null);
    try {
      await reset({ variables: { tripId: trip.id } });
      await refetch();
      setConfirmReset(false);
      toast(t.resetDone);
    } catch (err) {
      setResetError(messageFromError(err, t.resetFailed));
    }
  }

  let body: ReactNode;
  if (loading && !data) {
    body = (
      <View accessibilityLabel={t.loading} style={{ gap: space.m }}>
        <Skeleton style={{ height: 200, borderRadius: radius.card }} />
        <Skeleton style={{ height: 320, borderRadius: radius.card }} />
      </View>
    );
  } else if (error || !data?.trip || !prefs) {
    body = <ErrorBlock message={t.loadFailed} onRetry={() => void refetch()} />;
  } else {
    const anyReminder = REMINDER_KEYS.slice(0, 4).some((k) => prefs[k]);
    body = (
      <>
        <View style={styles.card}>
          <View style={{ gap: 2 }}>
            <Text variant="title" accessibilityRole="header">
              {t.subscribe}
            </Text>
            <Text variant="meta" color={colors.inkMuted}>
              {t.subscribeBody}
            </Text>
          </View>
          <View style={styles.apps}>
            {calendarApps(url, trip.name).map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="link"
                accessibilityLabel={t.subscribeIn(a.label)}
                onPress={() => void open(a.href)}
                style={({ pressed }) => [
                  styles.app,
                  pressed && { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Text variant="ui" style={styles.semibold}>
                  {a.label}
                </Text>
                <ExternalIcon size={14} color={colors.inkMuted} />
              </Pressable>
            ))}
          </View>
          <View style={styles.linkBox}>
            <Text variant="meta" color={colors.inkMuted}>
              {t.privateLinkHold}
            </Text>
            <Text variant="ui" color={colors.inkSecondary} selectable testID="calendar-link">
              {webcal}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.shareLabel}
            onPress={() => void share()}
            style={({ pressed }) => [styles.shareButton, pressed && { opacity: 0.85 }]}
          >
            <ShareIcon size={18} color={colors.surface} />
            <Text variant="strong" color={colors.surface}>
              {t.shareLink}
            </Text>
          </Pressable>
          <Text variant="meta" color={colors.inkMuted}>
            {t.anyoneWithLink}
          </Text>
          {isOwner && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmReset(true)}
              style={styles.reset}
            >
              <Text variant="ui" color={colors.negativeInk} style={styles.semibold}>
                {t.resetLink}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.card}>
          <View style={{ gap: 2, marginBottom: space.xs }}>
            <Text variant="title" accessibilityRole="header">
              {t.remindersForYou}
            </Text>
            <Text variant="meta" color={colors.inkMuted}>
              {t.remindersBody}
            </Text>
          </View>
          <View>
            {REMINDER_KEYS.map((key, i) => (
              <SwitchRow
                key={key}
                first={i === 0}
                title={t.reminders[key].title}
                description={t.reminders[key].when}
                value={prefs[key]}
                disabled={key === 'email' && !anyReminder}
                onChange={(v) => toggle(key, v)}
                testID={`reminder-${key}`}
              />
            ))}
          </View>
        </View>
      </>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } })
          }
          style={styles.back}
        >
          <ChevronLeftIcon size={16} color={colors.accentStrong} />
          <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
            {msgs.bookings.detail.allBookings}
          </Text>
        </Pressable>
        <Text variant="headline" accessibilityRole="header">
          {t.title}
        </Text>
        {body}
        <Button
          variant="secondary"
          label={t.done}
          onPress={() =>
            router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } })
          }
        />
      </ScrollView>
      {confirmReset && (
        <ConfirmSheet
          title={t.resetTitle}
          body={t.resetBody}
          confirmLabel={t.resetLink}
          busyLabel={t.resetting}
          busy={resetting}
          error={resetError}
          onConfirm={() => void runReset()}
          onClose={() => {
            setConfirmReset(false);
            setResetError(null);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, gap: space.m, paddingBottom: space.xl },
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.m,
    gap: space.s + 4,
  },
  apps: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  app: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderInput,
  },
  linkBox: {
    gap: 4,
    padding: space.s + 4,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bg,
  },
  shareButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderRadius: radius.control,
    backgroundColor: colors.sign,
  },
  reset: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
});

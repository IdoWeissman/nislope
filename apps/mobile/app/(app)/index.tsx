import { useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../src/components/Avatar';
import { Button } from '../../src/components/Button';
import { PlusIcon, SettingsIcon } from '../../src/components/Icons';
import { Logo } from '../../src/components/Logo';
import { Segmented } from '../../src/components/Segmented';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../src/components/States';
import { Text } from '../../src/components/Text';
import { TripsDocument } from '../../src/lib/trips';
import { useAuth } from '../../src/lib/auth';
import { WEB_URL } from '../../src/lib/config';
import { daysUntil, formatDateRange } from '../../src/lib/format';
import { useMe } from '../../src/lib/useMe';
import { colors, font, radius, space, TOUCH } from '../../src/theme/tokens';
import { useMessages } from '../../src/lib/language';
import { type Messages } from '../../../web/src/lib/i18n/messages';

export { TripsDocument };

/** Trip plates cycle sign blue, its raised tone and money green — white type on all three. */
const PLATES = [colors.sign, colors.signRaised, colors.money];
function status(start: string, end: string, tr: Messages['trips']) {
  const toStart = daysUntil(start);
  if (daysUntil(end) < 0) return { now: false, label: tr.past, countdown: '' };
  if (toStart <= 0) return { now: true, label: tr.happeningNow, countdown: '' };
  return {
    now: false,
    label: tr.upcoming,
    countdown: toStart === 1 ? tr.tomorrow : tr.inDays(toStart),
  };
}

/** One tick per trip day; days already lived are yellow (rules §2 · 02). */
function DayStrip({ start, end }: { start: string; end: string }) {
  const total = Math.max(1, daysUntil(end) - daysUntil(start) + 1);
  const lived = Math.min(total, Math.max(0, -daysUntil(start) + 1));
  const t = useMessages();
  return (
    <View style={styles.strip}>
      <View style={styles.ticks} aria-hidden>
        {Array.from({ length: Math.min(total, 21) }, (_, d) => (
          <View
            key={d}
            style={[
              styles.tick,
              d < lived
                ? { backgroundColor: colors.signal }
                : { backgroundColor: colors.surface, opacity: 0.3 },
            ]}
          />
        ))}
      </View>
      <Text variant="label" color={colors.surface} style={{ letterSpacing: 0 }}>
        {t.common.days(total)}
      </Text>
    </View>
  );
}

/** Your trips (rules §2 · 02), one column of trip cards on the phone. */
export default function TripsScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const t = useMessages();
  const tr = t.trips;
  const me = useMe();
  const { data, loading, error, refetch } = useQuery(TripsDocument);
  const [filter, setFilter] = useState<'upcoming' | 'past'>('upcoming');
  const [refreshing, setRefreshing] = useState(false);
  const initialLoading = loading && !data;
  const all = data?.trips ?? [];
  const trips = all.filter((t) => daysUntil(t.endDate) < 0 === (filter === 'past'));
  const upcoming = all.filter((t) => daysUntil(t.endDate) >= 0).length;
  const name = me.data?.me?.name ?? '';

  const refresh = async () => {
    setRefreshing(true);
    await refetch().catch(() => undefined);
    setRefreshing(false);
  };

  return (
    <View style={styles.fill}>
      <View style={[styles.header, { paddingTop: insets.top + space.s }]}>
        <Logo />
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.shell.settings}
            testID="open-settings"
            onPress={() => router.push('/settings')}
            style={styles.settings}
          >
            <SettingsIcon size={22} color={colors.surface} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr.signOutName(name)}
            onPress={() => void signOut()}
            style={styles.signOut}
          >
            <Text variant="ui" color={colors.surface} style={{ fontFamily: font.bold }}>
              {t.shell.signOut}
            </Text>
            {name ? <Avatar name={name} index={0} size={28} /> : null}
          </Pressable>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.titleRow}>
          <View style={{ gap: space.xs, flex: 1 }}>
            <Text variant="headline" accessibilityRole="header">
              {tr.title}
            </Text>
            {!initialLoading && !error && (
              <Text color={colors.inkMuted}>{tr.counts(upcoming, all.length - upcoming)}</Text>
            )}
          </View>
          <Button
            label={tr.newTrip}
            icon={<PlusIcon size={18} color={colors.surface} />}
            onPress={() => router.push('/new-trip')}
            style={styles.newTrip}
          />
        </View>
        <Segmented
          label={tr.filter}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'upcoming', label: tr.upcoming },
            { value: 'past', label: tr.past },
          ]}
        />
        {error && !data && <ErrorBlock message={tr.loadFailed} onRetry={() => void refetch()} />}
        {initialLoading &&
          [0, 1].map((i) => (
            <Skeleton key={i} style={{ height: 248, borderRadius: radius.card }} />
          ))}

        {trips.map((trip, i) => {
          const s = status(trip.startDate, trip.endDate, tr);
          const place = trip.destination.split(',')[0];
          return (
            <Pressable
              key={trip.id}
              accessibilityRole="link"
              accessibilityLabel={tr.cardLabel(
                trip.name,
                trip.destination,
                formatDateRange(trip.startDate, trip.endDate),
                s.label,
                s.countdown,
              )}
              onPress={() => router.push(`/trips/${trip.id}/overview`)}
              style={({ pressed }) => [styles.card, pressed && { borderColor: colors.borderInput }]}
            >
              <View style={[styles.plate, { backgroundColor: PLATES[i % PLATES.length] }]}>
                <View style={styles.plateTop}>
                  <View
                    style={[
                      styles.pill,
                      s.now
                        ? { backgroundColor: colors.signal }
                        : { backgroundColor: 'rgba(255, 255, 255, 0.15)' },
                    ]}
                  >
                    <Text
                      variant="meta"
                      color={s.now ? colors.sign : colors.surface}
                      style={{ fontFamily: font.bold }}
                    >
                      {s.label}
                    </Text>
                  </View>
                  {s.countdown ? (
                    <Text
                      variant="meta"
                      color={colors.surface}
                      style={{ fontFamily: font.semibold }}
                    >
                      {s.countdown}
                    </Text>
                  ) : null}
                </View>
                <View style={{ gap: space.s }}>
                  <Text
                    numberOfLines={1}
                    color={colors.surface}
                    style={{ fontFamily: font.extrabold, fontSize: 28, letterSpacing: -0.5 }}
                  >
                    {place}
                  </Text>
                  <DayStrip start={trip.startDate} end={trip.endDate} />
                </View>
              </View>
              <View style={styles.body}>
                <View style={{ gap: 2 }}>
                  <Text variant="title" numberOfLines={2}>
                    {trip.name}
                  </Text>
                  <Text variant="ui" color={colors.inkMuted}>
                    {trip.destination} · {formatDateRange(trip.startDate, trip.endDate)}
                  </Text>
                </View>
                <View style={styles.footer}>
                  <View style={styles.avatars}>
                    {trip.members.slice(0, 4).map((m, idx) => (
                      <Avatar
                        key={m.user.id}
                        name={m.user.name}
                        index={idx}
                        ring={colors.surface}
                      />
                    ))}
                  </View>
                  <Text variant="meta" color={colors.inkMuted} style={{ flexShrink: 1 }}>
                    {tr.activities(trip.proposalCounts.scheduled)} ·{' '}
                    {tr.openVotes(trip.proposalCounts.proposed)}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}

        {!initialLoading && !error && filter === 'past' && trips.length === 0 && (
          <EmptyBlock message={tr.noPastPhone} />
        )}
        {!initialLoading && filter === 'upcoming' && (
          <EmptyBlock
            message={trips.length === 0 ? tr.noTrips : tr.whereNext}
            action={{ label: tr.planNew, onPress: () => router.push('/new-trip') }}
          />
        )}
        <View style={styles.legal}>
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`${WEB_URL}/privacy`)}
            style={styles.legalLink}
          >
            <Text variant="ui" color={colors.inkMuted} style={{ fontFamily: font.semibold }}>
              {t.settings.privacy}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/delete-account')}
            style={styles.legalLink}
          >
            <Text variant="ui" color={colors.inkMuted} style={{ fontFamily: font.semibold }}>
              {t.settings.deleteAccount}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  newTrip: { paddingHorizontal: space.m },
  fill: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.sign,
    paddingHorizontal: space.m,
    paddingBottom: space.s,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  settings: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'center', justifyContent: 'center' },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: space.m },
  legalLink: { minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  signOut: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingLeft: space.s,
  },
  content: { padding: space.m, paddingTop: space.l, gap: space.l },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  plate: { height: 132, padding: space.m, justifyContent: 'space-between' },
  plateTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  pill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  ticks: { flex: 1, flexDirection: 'row', gap: 4 },
  tick: { flex: 1, height: 6, borderRadius: 999 },
  body: { padding: space.m + 4, gap: 14 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.m - 4,
  },
  avatars: { flexDirection: 'row', paddingRight: 8 },
});

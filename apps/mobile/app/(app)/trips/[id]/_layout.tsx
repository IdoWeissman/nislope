import { useApolloClient, useQuery, useSubscription } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { UsersIcon } from '../../../../src/components/Icons';
import { Logo } from '../../../../src/components/Logo';
import { ErrorBlock, Skeleton } from '../../../../src/components/States';
import { TabBar } from '../../../../src/components/TabBar';
import { Text } from '../../../../src/components/Text';
import { formatDateRange } from '../../../../src/lib/format';
import {
  TripContext,
  TripEventsDocument,
  TripShellDocument,
  type TripContextValue,
} from '../../../../src/lib/trip';
import { colors, font, space, TOUCH } from '../../../../src/theme/tokens';
import { useMessages, mirrored } from '../../../../src/lib/language';

// Back from any tab goes to the Overview first, then out of the trip.
export const unstable_settings = { anchor: 'overview' };

/**
 * The trip shell on phones (rules §1.4): a one-row sign header (back to trips, trip name and
 * dates, Live) over the five tabs. Any change someone else makes refetches what's on screen.
 */
export default function TripLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const client = useApolloClient();
  const t = useMessages();
  const sh = t.shell;
  const { data, loading, error, refetch } = useQuery(TripShellDocument, { variables: { id } });
  const trip = data?.trip;
  const meId = data?.me?.id;

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { error: liveError } = useSubscription(TripEventsDocument, {
    variables: { tripId: id },
    skip: !trip,
    onData: ({ data: event }) => {
      const e = event.data?.tripEvents;
      if (!e || e.actorId === meId) return; // our own change is already applied
      if (e.kind === 'TRIP_DELETED') {
        router.replace('/');
        void client.refetchQueries({ include: 'active' });
        return;
      }
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void client.refetchQueries({ include: 'active' }), 150);
    },
  });

  const value = useMemo<TripContextValue | null>(() => {
    if (!trip || !meId) return null;
    const role = trip.myRole;
    return { trip, viewerId: meId, canEdit: role !== 'VIEWER', isOwner: role === 'OWNER' };
  }, [trip, meId]);

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + space.xs }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sh.myTrips}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={styles.back}
      >
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" style={mirrored()}>
          <Path
            d="M15 18l-6-6 6-6"
            stroke={colors.surface}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Logo compact />
      </Pressable>
      <View style={styles.title}>
        {trip ? (
          <>
            <Text variant="strong" color={colors.surface} numberOfLines={1}>
              {trip.name}
            </Text>
            <Text variant="meta" color={colors.signInkSoft} numberOfLines={1}>
              {formatDateRange(trip.startDate, trip.endDate)}
            </Text>
          </>
        ) : (
          <Skeleton tone={colors.signRaised} style={{ height: 20, width: 160 }} />
        )}
      </View>
      {trip && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sh.membersCount(trip.members.length)}
          onPress={() => router.navigate({ pathname: '/trips/[id]/members', params: { id } })}
          style={({ pressed }) => [styles.members, pressed && { opacity: 0.7 }]}
        >
          <UsersIcon size={22} color={colors.surface} />
        </Pressable>
      )}
      {trip && (
        <View
          style={styles.live}
          accessible
          accessibilityLabel={liveError ? sh.reconnectingShort : sh.liveOn}
        >
          <View
            style={[
              styles.liveDot,
              { backgroundColor: liveError ? colors.signInkSoft : colors.live },
            ]}
          />
          <Text
            variant="meta"
            color={liveError ? colors.signInkSoft : colors.surface}
            style={{ fontFamily: font.bold }}
          >
            {liveError ? sh.reconnecting : sh.live}
          </Text>
        </View>
      )}
    </View>
  );

  if (!value) {
    return (
      <View style={styles.fill}>
        {header}
        <View style={styles.pad}>
          {loading || (!error && !data) ? (
            <>
              <Skeleton style={{ height: 32, width: '70%' }} />
              <Skeleton tone={colors.sign} style={{ height: 180, borderRadius: 12 }} />
              <Skeleton style={{ height: 220, borderRadius: 12 }} />
            </>
          ) : data && !data.trip ? (
            <ErrorBlock message={sh.noSuchTrip} onRetry={() => router.replace('/')} />
          ) : (
            <ErrorBlock message={sh.loadTripFailed} onRetry={() => void refetch()} />
          )}
        </View>
      </View>
    );
  }

  const attention = {
    bookings:
      value.trip.bookingStats.needsDetails > 0
        ? sh.missingDetails(value.trip.bookingStats.needsDetails)
        : undefined,
    proposals:
      value.trip.proposalCounts.proposed > 0
        ? sh.openVotes(value.trip.proposalCounts.proposed)
        : undefined,
  };

  return (
    <TripContext.Provider value={value}>
      <View style={styles.fill}>
        {header}
        <Tabs
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
          tabBar={(props) => <TabBar {...props} attention={attention} />}
        >
          <Tabs.Screen name="overview" options={{ title: sh.sections.overview }} />
          <Tabs.Screen name="itinerary" options={{ title: sh.sections.itinerary }} />
          <Tabs.Screen name="bookings" options={{ title: sh.sections.bookings }} />
          <Tabs.Screen name="proposals" options={{ title: sh.sections.proposals }} />
          <Tabs.Screen name="expenses" options={{ title: sh.sections.expenses }} />
          <Tabs.Screen name="members" options={{ title: sh.sections.members }} />
        </Tabs>
      </View>
    </TripContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.sign,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.s,
    paddingBottom: space.xs,
  },
  back: {
    minHeight: TOUCH,
    minWidth: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  title: { flex: 1, minWidth: 0 },
  members: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'center', justifyContent: 'center' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.s },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  pad: { padding: space.m, gap: space.m },
});

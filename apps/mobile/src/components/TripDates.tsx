import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../gql';
import { messageFromError } from '../lib/errors';
import { formatDateRange, formatDay } from '../lib/format';
import { canMoveBooking } from '../lib/moveTargets';
import { BOOKING_TYPES } from '../lib/shared';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { AlertIcon, ChevronRightIcon } from './Icons';
import { MoveBookingSheet } from './MoveBookingSheet';
import { Text } from './Text';
import { useToast } from './Toast';

export const TripDatesCheckDocument = graphql(`
  query TripDatesCheck($id: ID!) {
    trip(id: $id) {
      id
      startDate
      endDate
      nearMissBookings {
        id
        title
      }
      outsideBookings {
        id
        type
        title
        startLocal
      }
      datesToFit {
        startDate
        endDate
      }
    }
  }
`);

const UpdateTripDatesDocument = graphql(`
  mutation UpdateTripDates($tripId: ID!, $startDate: Date!, $endDate: Date!) {
    updateTripDates(tripId: $tripId, startDate: $startDate, endDate: $endDate) {
      unplannedCount
      trip {
        id
        startDate
        endDate
      }
    }
  }
`);

const day = (iso: string) => iso.slice(0, 10);

/** For pull to refresh: the notice and the list read their own query, so a screen refreshes it too. */
export function useRefetchTripDates() {
  const client = useApolloClient();
  return () => client.refetchQueries({ include: ['TripDatesCheck'] });
}

/** From another tab: `withAnchor` puts the Bookings list under the detail, so back returns to it. */
const openBooking = (tripId: string, bookingId: string) =>
  router.navigate(
    { pathname: '/trips/[id]/bookings/[bookingId]', params: { id: tripId, bookingId } },
    { withAnchor: true },
  );

/**
 * Near misses (GLOSSARY): bookings at most 2 days outside the trip's dates have no day on the
 * itinerary (rules M · App Itinerary, §2 · 03 Outside the dates). This names them and offers
 * editors the dates that fit them in one tap. Says nothing while loading, on an error, or when
 * there are none.
 */
export function NearMissNotice() {
  const { trip, canEdit } = useTrip();
  const toast = useToast();
  const { data } = useQuery(TripDatesCheckDocument, { variables: { id: trip.id } });
  const [mutate, { loading }] = useMutation(UpdateTripDatesDocument, {
    refetchQueries: 'active',
    awaitRefetchQueries: true,
  });
  const t = data?.trip;
  if (!t || t.nearMissBookings.length === 0) return null;
  const names = t.nearMissBookings.map((b) => b.title);
  const range = formatDateRange(t.startDate, t.endDate);
  const fit = t.datesToFit;

  const change = async (startDate: string, endDate: string) => {
    try {
      const res = await mutate({ variables: { tripId: trip.id, startDate, endDate } });
      const moved = res.data?.updateTripDates.unplannedCount ?? 0;
      toast(
        `Trip dates are now ${formatDateRange(startDate, endDate)}.${
          moved ? ` ${moved} ${moved === 1 ? 'plan' : 'plans'} moved to Unplanned.` : ''
        }`,
      );
    } catch (err) {
      toast(messageFromError(err, "Couldn't change the trip dates."), 'error');
    }
  };

  return (
    <View style={styles.notice}>
      <View style={styles.noticeText}>
        <AlertIcon size={20} color={colors.attentionInk} />
        <Text variant="ui" color={colors.attentionInk} style={{ flex: 1 }}>
          {names.length === 1 ? (
            <>
              <Text variant="ui" color={colors.attentionInk} style={styles.bold}>
                {names[0]}
              </Text>{' '}
              is outside the trip dates ({range}). What falls outside them isn’t on the itinerary.
            </>
          ) : (
            <>
              <Text variant="ui" color={colors.attentionInk} style={styles.bold}>
                {names.length} bookings are outside the trip dates ({range})
              </Text>
              : {names.join(' · ')}. What falls outside them isn’t on the itinerary.
            </>
          )}
        </Text>
      </View>
      {canEdit && fit && (
        <Button
          variant="secondary"
          busy={loading}
          label={loading ? 'Changing…' : `Change to ${formatDateRange(fit.startDate, fit.endDate)}`}
          onPress={() => void change(day(fit.startDate), day(fit.endDate))}
          style={{ alignSelf: 'flex-start' }}
        />
      )}
    </View>
  );
}

/**
 * Bookings more than 2 days from the trip's dates (GLOSSARY "Outside the trip"), listed apart
 * from the itinerary with no dates suggestion: they don't look like a date mistake. Each row opens
 * the booking, and editors get a Move button to send it to another trip. Says nothing while loading, on an error, or when there are none.
 */
export function OutsideTripBookings() {
  const { trip, canEdit } = useTrip();
  const client = useApolloClient();
  const [moving, setMoving] = useState<{ id: string; title: string } | null>(null);
  const { data } = useQuery(TripDatesCheckDocument, { variables: { id: trip.id } });
  const t = data?.trip;
  if (!t || t.outsideBookings.length === 0) return null;
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        <Text variant="title" accessibilityRole="header">
          Outside the trip
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          More than 2 days from the trip dates ({formatDateRange(t.startDate, t.endDate)}): what
          falls outside them isn’t on the itinerary.
        </Text>
      </View>
      {t.outsideBookings.map((b) => {
        const type = BOOKING_TYPES[b.type];
        const when = b.startLocal ? formatDay(b.startLocal.slice(0, 10)) : '';
        return (
          <View key={b.id} style={styles.row}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${type.label} booking: ${b.title}${when ? `, ${when}` : ''}`}
              onPress={() => openBooking(trip.id, b.id)}
              style={({ pressed }) => [styles.open, pressed && { backgroundColor: colors.bg }]}
            >
              <View style={styles.chip}>
                <Text variant="label" color={colors.accentStrong} style={styles.extrabold}>
                  {type.code}
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="strong" numberOfLines={1}>
                  {b.title}
                </Text>
                {when ? (
                  <Text variant="meta" color={colors.inkMuted}>
                    {when}
                  </Text>
                ) : null}
              </View>
              {!canMoveBooking(canEdit) && <ChevronRightIcon size={18} color={colors.inkMuted} />}
            </Pressable>
            {canMoveBooking(canEdit) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Move ${b.title} to another trip`}
                onPress={() => setMoving({ id: b.id, title: b.title })}
                style={({ pressed }) => [styles.move, pressed && { backgroundColor: colors.bg }]}
              >
                <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
                  Move
                </Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {moving && (
        <MoveBookingSheet
          tripId={trip.id}
          bookingId={moving.id}
          title={moving.title}
          onClose={() => setMoving(null)}
          onMoved={async () => {
            await client.refetchQueries({ include: 'active' });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  extrabold: { fontFamily: font.extrabold },
  notice: {
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.attention,
    backgroundColor: colors.tintOrange,
  },
  noticeText: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s + 2 },
  panel: { backgroundColor: colors.surface, borderRadius: radius.card, paddingVertical: 4 },
  panelHead: { paddingHorizontal: space.m, paddingVertical: space.m - 4, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  open: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    minHeight: TOUCH + 8,
    paddingLeft: space.m,
    paddingRight: space.s,
    paddingVertical: space.s,
  },
  move: {
    minWidth: TOUCH,
    minHeight: TOUCH,
    marginRight: space.s,
    paddingHorizontal: space.s,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.accentTint,
  },
});

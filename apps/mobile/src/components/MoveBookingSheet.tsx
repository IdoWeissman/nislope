import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../gql';
import { messageFromError } from '../lib/errors';
import { formatDateRange } from '../lib/format';
import { sortMoveTargets } from '../lib/moveTargets';
import { colors, font, radius, space } from '../theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from './States';
import { Text } from './Text';
import { useToast } from './Toast';
import { useMessages } from '../lib/language';

const MoveTargetsDocument = graphql(`
  query MoveTargets($tripId: ID!, $bookingId: ID!) {
    trip(id: $tripId) {
      id
      booking(id: $bookingId) {
        id
        moveTargets {
          containsBooking
          trip {
            id
            name
            destination
            startDate
            endDate
          }
        }
      }
    }
  }
`);

const MoveBookingDocument = graphql(`
  mutation MoveBooking($id: ID!, $toTripId: ID!) {
    moveBooking(id: $id, toTripId: $toTripId) {
      id
    }
  }
`);

/**
 * Moves a booking to another trip the person can edit (rules · App move booking): a sheet with
 * the trips as 64px radio rows (those whose dates fit first, marked) and a sticky Move button.
 */
export function MoveBookingSheet({
  tripId,
  bookingId,
  title,
  onClose,
  onMoved,
}: {
  tripId: string;
  bookingId: string;
  title: string;
  onClose: () => void;
  /** Called after the move, with the trip it went to. */
  onMoved: (toTripId: string) => void | Promise<void>;
}) {
  const m = useMessages().bookings.move;
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(MoveTargetsDocument, {
    variables: { tripId, bookingId },
    fetchPolicy: 'network-only',
  });
  const [move, { loading: moving }] = useMutation(MoveBookingDocument);
  const [chosen, setChosen] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const targets = sortMoveTargets(data?.trip?.booking?.moveTargets ?? []);
  const target = targets.find((x) => x.trip.id === chosen)?.trip;

  async function submit() {
    if (!target) return;
    setFailed(null);
    try {
      await move({ variables: { id: bookingId, toTripId: target.id } });
    } catch (err) {
      setFailed(messageFromError(err, m.failed));
      return;
    }
    toast(m.moved(title, target.name));
    onClose();
    // The booking has moved: a failed refresh isn't a failed move.
    await Promise.resolve(onMoved(target.id)).catch(() => undefined);
  }

  return (
    <Sheet
      title={m.title}
      onClose={onClose}
      footer={
        <View style={{ gap: space.s }}>
          {failed && (
            <Text accessibilityRole="alert" color={colors.negativeInk}>
              {failed}
            </Text>
          )}
          <Button
            busy={moving}
            disabled={!target}
            label={moving ? m.moving : target ? m.moveTo(target.name) : m.moveBooking}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      <View style={{ gap: space.m }}>
        <Text variant="ui" color={colors.inkSecondary}>
          <Text variant="ui" style={styles.bold}>
            {title}
          </Text>{' '}
          {m.body}
        </Text>
        {loading && !data ? (
          <View accessibilityLabel={m.loading} style={{ gap: space.s }}>
            <Skeleton style={styles.skeleton} />
            <Skeleton style={styles.skeleton} />
          </View>
        ) : error && !data ? (
          <ErrorBlock message={m.loadFailed} onRetry={() => void refetch()} />
        ) : targets.length === 0 ? (
          <EmptyBlock message={m.noTargetApp} />
        ) : (
          <View accessibilityRole="radiogroup" style={{ gap: space.s }}>
            {targets.map(({ trip: t, containsBooking }) => {
              const on = chosen === t.id;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${t.name}, ${t.destination}, ${formatDateRange(t.startDate, t.endDate)}${containsBooking ? m.datesFitSr : ''}`}
                  onPress={() => setChosen(t.id)}
                  style={[styles.row, on && styles.rowOn]}
                >
                  <View style={[styles.radio, on && styles.radioOn]}>
                    {on && <View style={styles.dot} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="strong" numberOfLines={1}>
                      {t.name}
                    </Text>
                    <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                      {t.destination} · {formatDateRange(t.startDate, t.endDate)}
                    </Text>
                  </View>
                  {containsBooking && (
                    <View style={styles.fit}>
                      <Text variant="label" color={colors.accentStrong}>
                        {m.datesFit}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  skeleton: { height: 64, borderRadius: radius.card },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  rowOn: { borderColor: colors.accentStrong, backgroundColor: colors.accentTint },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.accentStrong },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accentStrong },
  fit: {
    minHeight: 24,
    justifyContent: 'center',
    borderRadius: radius.chip,
    paddingHorizontal: space.s,
    backgroundColor: colors.accentTint,
  },
});

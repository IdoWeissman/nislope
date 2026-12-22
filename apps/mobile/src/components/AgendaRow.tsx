import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { BookingType } from '../gql/graphql';
import { BOOKING_TYPES, type AgendaState } from '../lib/shared';
import { useMessages } from '../lib/language';
import { scaledWidth } from '../lib/textScale';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { ChevronRightIcon, ExternalIcon, PinIcon } from './Icons';
import { Skeleton } from './States';
import { Text } from './Text';

export interface AgendaRowItem {
  time?: string | null;
  title: string;
  subtitle?: string | null;
  booking?: { type: BookingType } | null;
}

/**
 * One timetable row (rules §1.5 Timetable rows), shared by Overview and Itinerary: the big time,
 * the type chip (booked = solid tint, a plan nobody booked = dashed PLAN), title and subtitle.
 * Now and Next lift; done rows are muted. `onOpen` makes the row a button with a chevron that opens
 * the plan. With `onOpenPlace` (a booking at a real place) it carries a "Place details" line and opens
 * App place details. `onDirections` adds the way there under the row.
 */
export function AgendaRow({
  item,
  state = 'untimed',
  first = false,
  note,
  onOpen,
  onOpenPlace,
  onDirections,
}: {
  item: AgendaRowItem;
  state?: AgendaState;
  first?: boolean;
  /** The plan's notes, one line. */
  note?: string | null;
  onOpen?: () => void;
  onOpenPlace?: () => void;
  onDirections?: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const o = useMessages().overview;
  const stateSr =
    state === 'done'
      ? `${o.stateDone}, `
      : state === 'now'
        ? `${o.stateNow}, `
        : state === 'next'
          ? `${o.stateNext}, `
          : '';
  const done = state === 'done';
  const type = item.booking ? BOOKING_TYPES[item.booking.type] : null;
  const label = `${stateSr}${item.time ?? o.anyTime}, ${type ? type.label : o.plan}: ${item.title}${item.subtitle ? `, ${item.subtitle}` : ''}`;
  const press = onOpen ?? onOpenPlace;
  const Main = press ? Pressable : View;
  return (
    <View style={[styles.block, !first && styles.hairline, state === 'now' && styles.nowRow]}>
      <Main
        accessible
        {...(press
          ? {
              accessibilityRole: 'button' as const,
              accessibilityLabel: onOpen ? label : `${label}. ${o.app.placeDetails}`,
              onPress: press,
              android_ripple: { color: colors.surfaceMuted },
            }
          : { accessibilityLabel: label })}
        style={styles.main}
      >
        <Text
          variant="timetable"
          color={done ? colors.inkMuted : state === 'next' ? colors.accentStrong : colors.ink}
          numberOfLines={1}
          style={{ width: scaledWidth(64, fontScale) }}
        >
          {item.time ?? '—'}
        </Text>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.chips}>
            <View
              style={[
                styles.chip,
                type ? styles.chipBooked : styles.chipPlan,
                done && { opacity: 0.6 },
              ]}
            >
              <Text variant="label" color={colors.accentStrong} style={{ letterSpacing: 0.4 }}>
                {type ? type.code : 'PLAN'}
              </Text>
            </View>
            {(state === 'now' || state === 'next') && (
              <View style={[styles.pill, state === 'now' ? styles.pillNow : styles.pillNext]}>
                <Text
                  variant="label"
                  color={state === 'now' ? colors.sign : colors.accentStrong}
                  style={{ letterSpacing: 0 }}
                >
                  {state === 'now' ? o.now : o.next}
                </Text>
              </View>
            )}
          </View>
          <Text variant="strong" color={done ? colors.inkMuted : colors.ink}>
            {item.title}
          </Text>
          {item.subtitle ? (
            <Text variant="meta" color={colors.inkMuted}>
              {item.subtitle}
            </Text>
          ) : null}
          {note ? (
            <Text variant="meta" color={colors.inkSecondary} numberOfLines={1}>
              {note}
            </Text>
          ) : null}
          {onOpenPlace && !onOpen && (
            <View style={styles.place}>
              <PinIcon size={14} color={colors.accentStrong} />
              <Text variant="meta" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                {o.app.placeDetails}
              </Text>
            </View>
          )}
        </View>
        {onOpen && (
          <View style={styles.chevron}>
            <ChevronRightIcon size={18} color={colors.inkMuted} />
          </View>
        )}
      </Main>
      {onDirections && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${o.directions}, ${item.title}`}
          onPress={onDirections}
          style={({ pressed }) => [
            styles.directions,
            // lined up under the title, past the time
            { marginStart: scaledWidth(64, fontScale) + space.m },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {o.directions}
          </Text>
          <ExternalIcon size={14} color={colors.accentStrong} />
        </Pressable>
      )}
    </View>
  );
}

/** Three timetable-shaped placeholders (loading). */
export function AgendaSkeleton() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.row, i > 0 && styles.hairline]}>
          <Skeleton style={{ width: 56, height: 22 }} />
          <Skeleton style={{ flex: 1, height: 36 }} />
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.s,
    paddingHorizontal: space.m,
    paddingVertical: space.m - 4,
  },
  block: { paddingHorizontal: space.m, paddingVertical: space.m - 4 },
  chevron: { alignSelf: 'center' },
  directions: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    marginBottom: -space.s,
  },
  main: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  place: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingTop: 2 },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  nowRow: { backgroundColor: colors.signalTint },
  chips: { flexDirection: 'row', gap: space.s, alignItems: 'center' },
  chip: { borderRadius: radius.chip, paddingHorizontal: 6, paddingVertical: 2 },
  chipBooked: { backgroundColor: colors.accentTint },
  chipPlan: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accentStrong },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillNow: { backgroundColor: colors.signal },
  pillNext: { borderWidth: 1, borderColor: colors.accentStrong },
});

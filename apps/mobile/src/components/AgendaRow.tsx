import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { BookingType } from '../gql/graphql';
import { BOOKING_TYPES, type AgendaState } from '../lib/shared';
import { colors, radius, space } from '../theme/tokens';
import { Skeleton } from './States';
import { Text } from './Text';

const STATE_SR: Record<AgendaState, string> = {
  done: 'Done, ',
  now: 'Happening now, ',
  next: 'Next, ',
  ahead: '',
  untimed: '',
};

export interface AgendaRowItem {
  time?: string | null;
  title: string;
  subtitle?: string | null;
  booking?: { type: BookingType } | null;
}

/**
 * One timetable row (rules §1.5 Timetable rows), shared by Overview and Itinerary: the big time,
 * the type chip (booked = solid tint, a plan nobody booked = dashed PLAN), title and subtitle.
 * Now and Next lift; done rows are muted and struck. `action` sits on the right (Move to…).
 */
export function AgendaRow({
  item,
  state = 'untimed',
  first = false,
  action,
}: {
  item: AgendaRowItem;
  state?: AgendaState;
  first?: boolean;
  action?: ReactNode;
}) {
  const done = state === 'done';
  const type = item.booking ? BOOKING_TYPES[item.booking.type] : null;
  return (
    <View style={[styles.row, !first && styles.hairline, state === 'now' && styles.nowRow]}>
      <View
        accessible
        accessibilityLabel={`${STATE_SR[state]}${item.time ?? 'Any time'}, ${type ? type.label : 'Plan'}: ${item.title}${item.subtitle ? `, ${item.subtitle}` : ''}`}
        style={styles.main}
      >
        <Text
          variant="timetable"
          color={done ? colors.inkMuted : state === 'next' ? colors.accentStrong : colors.ink}
          style={[styles.time, done && styles.struck]}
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
                  {state === 'now' ? 'Now' : 'Next'}
                </Text>
              </View>
            )}
          </View>
          <Text
            variant="strong"
            color={done ? colors.inkMuted : colors.ink}
            style={done && styles.struck}
          >
            {item.title}
          </Text>
          {item.subtitle ? (
            <Text variant="meta" color={colors.inkMuted}>
              {item.subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {action}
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
  main: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  nowRow: { backgroundColor: colors.signalTint },
  time: { width: 64 },
  struck: { textDecorationLine: 'line-through' },
  chips: { flexDirection: 'row', gap: space.s, alignItems: 'center' },
  chip: { borderRadius: radius.chip, paddingHorizontal: 6, paddingVertical: 2 },
  chipBooked: { backgroundColor: colors.accentTint },
  chipPlan: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accentStrong },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillNow: { backgroundColor: colors.signal },
  pillNext: { borderWidth: 1, borderColor: colors.accentStrong },
});

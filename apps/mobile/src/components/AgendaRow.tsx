import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { BookingType } from '../gql/graphql';
import { BOOKING_TYPES, type AgendaState } from '../lib/shared';
import { useMessages } from '../lib/language';
import { scaledWidth } from '../lib/textScale';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { ChevronRightIcon, ExternalIcon, PinIcon } from './Icons';
import { Faces } from './itinerary/Faces';
import { IssueNotes, type PlanIssue } from './itinerary/IssueNotes';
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
 * the plan or the booking. `onOpenPlace` and `onDirections` are links of their own under the row.
 */
export function AgendaRow({
  item,
  state = 'untimed',
  first = false,
  note,
  issues,
  joining,
  onOpen,
  onOpenPlace,
  onDirections,
}: {
  item: AgendaRowItem;
  state?: AgendaState;
  first?: boolean;
  /** The plan's notes, one line. */
  note?: string | null;
  /** What doesn't work about it (closed, a clash). */
  issues?: readonly PlanIssue[];
  /** A plan's answers, on a trip with others: who's in, and whether the viewer said they're out. */
  joining?: { people: { id: string; name: string }[]; names: string; out: boolean };
  onOpen?: () => void;
  onOpenPlace?: () => void;
  onDirections?: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const msgs = useMessages();
  const o = msgs.overview;
  const j = msgs.itinerary.joining;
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
  const Main = onOpen ? Pressable : View;
  return (
    <View style={[styles.block, !first && styles.hairline, state === 'now' && styles.nowRow]}>
      <Main
        accessible
        {...(onOpen
          ? {
              accessibilityRole: 'button' as const,
              accessibilityLabel: [
                label,
                ...(joining?.out ? [j.youreOut] : []),
                ...(joining?.names ? [j.joiningSr(joining.names)] : []),
                ...(issues ?? []).map((i) => i.message),
              ].join('. '),
              onPress: onOpen,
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
            {joining?.out && (
              <View style={[styles.pill, styles.pillOut]}>
                <Text variant="label" color={colors.inkSecondary} style={{ letterSpacing: 0 }}>
                  {j.youreOut}
                </Text>
              </View>
            )}
          </View>
          <Text variant="strong" color={done ? colors.inkMuted : colors.ink}>
            {item.title}
          </Text>
          {item.subtitle || joining ? (
            <View style={styles.meta}>
              <Text variant="meta" color={colors.inkMuted} style={{ flex: 1 }}>
                {item.subtitle}
              </Text>
              {joining && joining.people.length > 0 && (
                <Faces
                  people={joining.people}
                  ring={state === 'now' ? colors.signalTint : colors.surface}
                />
              )}
              {joining && joining.people.length === 0 && !done && (
                <Text variant="meta" color={colors.inkSecondary}>
                  {j.ask}
                </Text>
              )}
            </View>
          ) : null}
          {note ? (
            <Text variant="meta" color={colors.inkSecondary} numberOfLines={1}>
              {note}
            </Text>
          ) : null}
          {issues && <IssueNotes issues={issues} />}
        </View>
        {onOpen && (
          <View style={styles.chevron}>
            <ChevronRightIcon size={18} color={colors.inkMuted} />
          </View>
        )}
      </Main>
      {(onOpenPlace || onDirections) && (
        // lined up under the title, past the time
        <View style={[styles.links, { marginStart: scaledWidth(64, fontScale) + space.m }]}>
          {onOpenPlace && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${o.app.placeDetails}, ${item.title}`}
              onPress={onOpenPlace}
              style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}
            >
              <PinIcon size={14} color={colors.accentStrong} />
              <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                {o.app.placeDetails}
              </Text>
            </Pressable>
          )}
          {onDirections && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${o.directions}, ${item.title}`}
              onPress={onDirections}
              style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}
            >
              <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                {o.directions}
              </Text>
              <ExternalIcon size={14} color={colors.accentStrong} />
            </Pressable>
          )}
        </View>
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
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.l,
    marginBottom: -space.s,
  },
  link: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  main: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  nowRow: { backgroundColor: colors.signalTint },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, alignItems: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  chip: { borderRadius: radius.chip, paddingHorizontal: 6, paddingVertical: 2 },
  chipBooked: { backgroundColor: colors.accentTint },
  chipPlan: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accentStrong },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillOut: { backgroundColor: colors.surfaceMuted },
  pillNow: { backgroundColor: colors.signal },
  pillNext: { borderWidth: 1, borderColor: colors.accentStrong },
});

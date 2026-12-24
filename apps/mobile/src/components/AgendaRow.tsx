import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { BookingType } from '../gql/graphql';
import {
  BOOKING_TYPES,
  partUntil,
  shownEnd,
  whenText,
  type AgendaState,
  type PartOfDay,
} from '../lib/shared';
import { useMessages } from '../lib/language';
import { isLargeText, scaledWidth } from '../lib/textScale';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { ChevronRightIcon, ExternalIcon, PinIcon } from './Icons';
import { Faces } from './itinerary/Faces';
import { IssueNotes, type PlanIssue } from './itinerary/IssueNotes';
import { Skeleton } from './States';
import { Text } from './Text';

/** The times' column: wide enough for "Afternoon" at the size of a title. */
const TIME_COLUMN = 76;

export interface AgendaRowItem {
  time?: string | null;
  title: string;
  subtitle?: string | null;
  booking?: { type: BookingType; confirmationCode?: string | null } | null;
  activity?: { partOfDay?: PartOfDay | null } | null;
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
  out = false,
  leads = false,
  end,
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
  /** A plan's answers, on a trip with others: who's in, and whether the viewer has yet to say. */
  joining?: { people: { id: string; name: string }[]; names: string; unanswered: boolean };
  /** The viewer said they're not joining: it's what the group does, not where they are. */
  out?: boolean;
  /** Next is yellow here; elsewhere a board above the rows already carries it (Overview). */
  leads?: boolean;
  /** When it ends (`endsAt`), said on the one line for what's on without the viewer. */
  end?: string | null;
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
  // Above 1.3× the time goes over the title: beside it, words and codes break apart (§1.6).
  const large = isLargeText(fontScale);
  const asks = !!joining?.unanswered && !done;
  const here = state === 'now';
  const outlined = state === 'next' && !leads;
  const when = whenText({ startTime: item.time, partOfDay: item.activity?.partOfDay });
  const time = (
    <Text
      // a word doesn't fit the column at a time's size; it may take two lines ("אחר הצהריים")
      variant={item.time || !when ? 'timetable' : 'strong'}
      color={done ? colors.inkMuted : state === 'next' ? colors.accentStrong : colors.ink}
      numberOfLines={item.time || !when ? 1 : 2}
      style={[!item.time && styles.part, !large && { width: scaledWidth(TIME_COLUMN, fontScale) }]}
    >
      {when ?? '—'}
    </Text>
  );
  const title = (
    <Text variant="strong" color={done ? colors.inkMuted : colors.ink}>
      {item.title}
    </Text>
  );
  const until =
    state === 'during' && item.activity?.partOfDay ? `, ${partUntil(item.activity.partOfDay)}` : '';
  const label = `${stateSr}${when ?? o.anyTime}${until}, ${type ? type.label : o.plan}: ${item.title}${item.subtitle ? `, ${item.subtitle}` : ''}`;
  const { place, code } = splitCode(item.subtitle, item.booking?.confirmationCode);
  const Main = onOpen ? Pressable : View;
  // On now without them: one line, so what's next for them comes first on a small phone.
  if (out && state === 'now')
    return (
      <Main
        accessible
        accessibilityLabel={`${label}. ${j.youreOut}`}
        {...(onOpen
          ? {
              accessibilityRole: 'button' as const,
              onPress: onOpen,
              android_ripple: { color: colors.surfaceMuted },
            }
          : null)}
        style={[styles.awayLine, !first && styles.hairline]}
      >
        <Text variant="ui" color={colors.inkSecondary} style={{ flex: 1 }}>
          {j.nowWithoutYou(item.title, shownEnd(end))}
        </Text>
        {onOpen && <ChevronRightIcon size={18} color={colors.inkMuted} />}
      </Main>
    );
  return (
    <View style={[styles.block, !first && styles.hairline, here && styles.nowRow]}>
      <Main
        accessible
        {...(onOpen
          ? {
              accessibilityRole: 'button' as const,
              accessibilityLabel: [
                label,
                ...(out ? [j.youreOut] : []),
                ...(asks ? [j.askYou] : []),
                ...(joining?.names ? [j.joiningSr(joining.names)] : []),
                ...(issues ?? []).map((i) => i.message),
              ].join('. '),
              onPress: onOpen,
              android_ripple: { color: colors.surfaceMuted },
            }
          : { accessibilityLabel: out ? `${label}. ${j.youreOut}` : label })}
        style={styles.main}
      >
        {!large && time}
        <View style={{ flex: 1, gap: 4 }}>
          {large && time}
          {large && title}
          <View style={styles.chips}>
            <View
              style={[
                styles.chip,
                type ? styles.chipBooked : styles.chipPlan,
                done && (type ? styles.chipBookedDone : styles.chipPlanDone),
              ]}
            >
              <Text
                variant="label"
                color={done ? colors.inkMuted : colors.accentStrong}
                style={{ letterSpacing: 0.4 }}
              >
                {type ? type.code : 'PLAN'}
              </Text>
            </View>
            {(state === 'now' || state === 'next') && (
              <View style={[styles.pill, outlined ? styles.pillNext : styles.pillNow]}>
                <Text
                  variant="label"
                  color={outlined ? colors.accentStrong : colors.sign}
                  style={{ letterSpacing: 0 }}
                >
                  {state === 'now' ? o.now : o.next}
                </Text>
              </View>
            )}
            {state === 'during' && item.activity?.partOfDay && (
              <View style={[styles.pill, styles.pillOut]}>
                <Text variant="label" color={colors.inkSecondary} style={{ letterSpacing: 0 }}>
                  {partUntil(item.activity.partOfDay)}
                </Text>
              </View>
            )}
            {out && (
              <View style={[styles.pill, styles.pillOut]}>
                <Text variant="label" color={colors.inkSecondary} style={{ letterSpacing: 0 }}>
                  {j.youreOut}
                </Text>
              </View>
            )}
            {asks && (
              <View style={[styles.pill, styles.pillAsk]}>
                <Text variant="label" color={colors.accentStrong} style={{ letterSpacing: 0 }}>
                  {j.askYou}
                </Text>
              </View>
            )}
          </View>
          {!large && title}
          {place || joining ? (
            <View style={large ? styles.metaLarge : styles.meta}>
              {place || !large ? (
                <Text
                  variant="meta"
                  color={colors.inkMuted}
                  style={large ? undefined : { flex: 1 }}
                >
                  {place}
                </Text>
              ) : null}
              {joining && joining.people.length > 0 && (
                <Faces people={joining.people} ring={here ? colors.signalTint : colors.surface} />
              )}
              {joining && joining.people.length === 0 && !done && !asks && (
                <Text variant="meta" color={colors.inkSecondary}>
                  {j.ask}
                </Text>
              )}
            </View>
          ) : null}
          {code ? (
            // what's shown at the door: on its own line, never broken (§1.6)
            <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
              {code}
            </Text>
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
        <View
          style={[
            styles.links,
            !large && { marginStart: scaledWidth(TIME_COLUMN, fontScale) + space.m },
          ]}
        >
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

/** "Bairro Alto · ref. FD-20491" as its place and its code: beside faces, the two don't fit a line. */
export function splitCode(
  subtitle: string | null | undefined,
  code: string | null | undefined,
): { place: string | null; code: string | null } {
  const ref = `ref. ${code}`;
  if (!subtitle || !code || !subtitle.endsWith(ref)) return { place: subtitle ?? null, code: null };
  return { place: subtitle.slice(0, -ref.length).replace(/ · $/, '') || null, code: ref };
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
  awayLine: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  main: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  nowRow: { backgroundColor: colors.signalTint },
  part: { letterSpacing: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, alignItems: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  metaLarge: { alignItems: 'flex-start', gap: space.xs },
  chip: { borderRadius: radius.chip, paddingHorizontal: 6, paddingVertical: 2 },
  chipBooked: { backgroundColor: colors.accentTint },
  chipBookedDone: { backgroundColor: colors.surfaceMuted },
  chipPlanDone: { borderColor: colors.inkMuted },
  chipPlan: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accentStrong },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillOut: { backgroundColor: colors.surfaceMuted },
  pillAsk: { backgroundColor: colors.accentTint },
  pillNow: { backgroundColor: colors.signal },
  pillNext: { borderWidth: 1, borderColor: colors.accentStrong },
});

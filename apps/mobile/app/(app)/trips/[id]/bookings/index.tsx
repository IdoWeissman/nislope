import { useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { CodePlate } from '../../../../../src/components/CodePlate';
import {
  AlertIcon,
  BellIcon,
  ChevronDownIcon,
  ExternalIcon,
} from '../../../../../src/components/Icons';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Button } from '../../../../../src/components/Button';
import { Text } from '../../../../../src/components/Text';
import { NearMissNotice, useRefetchTripDates } from '../../../../../src/components/TripDates';
import { graphql } from '../../../../../src/gql';
import type { BookingListItemFragment } from '../../../../../src/gql/graphql';
import { bookingTimetable, stayingLine } from '../../../../../src/lib/bookingTimetable';
import { nowHHMM, todayIn } from '../../../../../src/lib/format';
import { scaledWidth } from '../../../../../src/lib/textScale';
import {
  BOOKING_TYPES,
  FILTER_GROUPS,
  bookingPrice,
  bookingWhen,
  dayHeading,
  dayShift,
  localTime,
  missingList,
  type BookingRow,
} from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { useNow } from '../../../../../src/lib/useNow';
import { useMessages } from '../../../../../src/lib/language';
import { colors, font, radius, space, text, TOUCH } from '../../../../../src/theme/tokens';

export const BookingListDocument = graphql(`
  query BookingList($id: ID!) {
    trip(id: $id) {
      id
      bookings {
        ...BookingListItem
      }
    }
  }

  fragment BookingListItem on Booking {
    id
    type
    status
    title
    provider
    confirmationCode
    bookingUrl
    startLocal
    endLocal
    price
    currency
    travellers
    missingFields
    segments {
      id
      number
      fromCode
      fromName
      toCode
      toName
      departLocal
      arriveLocal
    }
    attachments {
      id
    }
  }
`);

type Booking = BookingListItemFragment;
type Row = BookingRow<Booking>;
type Filter = (typeof FILTER_GROUPS)[number]['value'];
const typesOf = (f: Filter) => FILTER_GROUPS.find((g) => g.value === f)!.types as readonly string[];

/**
 * Bookings on the phone (rules §2 · 08 and M1–M4 · App Bookings): a timetable, one row per booking
 * and per leg, grouped by day. Mid-trip it opens on today; finished days fold into one line.
 */
export default function BookingsScreen() {
  const { trip, canEdit } = useTrip();
  const nowMs = useNow();
  const { data, loading, error, refetch } = useQuery(BookingListDocument, {
    variables: { id: trip.id },
  });
  const m = useMessages().bookings;
  const [filter, setFilter] = useState<Filter>('ALL');
  const [showEarlier, setShowEarlier] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const refetchTripDates = useRefetchTripDates();
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([refetch(), refetchTripDates()]).catch(() => undefined);
    setRefreshing(false);
  };
  const add = () => router.push({ pathname: '/trips/[id]/bookings/add', params: { id: trip.id } });
  const calendar = () =>
    router.push({ pathname: '/trips/[id]/bookings/calendar', params: { id: trip.id } });
  // A leg's row opens the booking on that leg.
  const open = (b: Booking, leg = 0) =>
    router.push({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId: b.id, ...(leg > 0 ? { leg: String(leg) } : {}) },
    });

  const header = (
    <View style={styles.headRow}>
      <Text variant="headline" accessibilityRole="header" style={styles.heading}>
        {m.title}
      </Text>
      <View style={styles.headActions}>
        {canEdit && <Button label={m.addBooking} onPress={add} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={m.calendarReminders}
          onPress={calendar}
          style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
        >
          <BellIcon size={20} color={colors.ink} />
        </Pressable>
      </View>
    </View>
  );

  let body;
  if (loading && !data) {
    body = (
      <>
        <Skeleton style={{ height: TOUCH, borderRadius: 999 }} />
        <Skeleton style={{ height: 280, borderRadius: radius.card }} />
      </>
    );
  } else if (error || !data?.trip) {
    body = <ErrorBlock message={m.loadFailed} onRetry={() => void refetch()} />;
  } else if (data.trip.bookings.length === 0) {
    body = (
      <EmptyBlock
        message={m.app.empty}
        action={canEdit ? { label: m.addFirst, onPress: add } : undefined}
      />
    );
  } else {
    const all = data.trip.bookings;
    const tz = trip.timeZone;
    const today = todayIn(tz, new Date(nowMs));
    const nowKey = `${today}T${nowHHMM(tz, new Date(nowMs))}`;
    const shown = all.filter((b) => typesOf(filter).includes(b.type));
    const t = bookingTimetable(shown, today, nowKey);
    const rowCount = (f: Filter) =>
      bookingTimetable(
        all.filter((b) => typesOf(f).includes(b.type)),
        today,
        nowKey,
      ).rows.length;
    const needs = shown.filter((b) => b.missingFields.length > 0);
    const first = needs[0];
    const midTrip = today >= trip.startDate.slice(0, 10) && today <= trip.endDate.slice(0, 10);
    const days = showEarlier ? [...t.earlier, ...t.rest] : t.rest;
    const alertAfterToday = midTrip && days.some((d) => d.date === today);

    body = (
      <>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={m.filterByType}
          style={styles.pillTrack}
          contentContainerStyle={styles.pills}
        >
          {FILTER_GROUPS.map((g) => {
            const on = g.value === filter;
            const count = rowCount(g.value);
            // Empty types hide; All and the active filter always stay.
            if (count === 0 && g.value !== 'ALL' && !on) return null;
            return (
              <Pressable
                key={g.value}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${g.label}, ${m.countBookings(count)}`}
                onPress={() => setFilter(g.value)}
                style={[styles.pill, on && styles.pillOn]}
              >
                <Text variant="ui" color={on ? colors.surface : colors.ink} style={styles.bold}>
                  {g.label}
                </Text>
                <Text variant="meta" color={on ? colors.signInkSoft : colors.inkMuted}>
                  {count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {first && !alertAfterToday && (
          <Pressable accessibilityRole="link" onPress={() => open(first)} style={styles.alert}>
            <AlertIcon size={20} color={colors.attentionInk} />
            <Text variant="ui" style={{ flex: 1 }}>
              <Text variant="ui" style={styles.bold}>
                {first.title}
              </Text>{' '}
              {m.isMissing(missingList(first.missingFields))}
              {needs.length > 1 ? m.moreNeed(needs.length - 1) : ''}.{' '}
              <Text variant="ui" color={colors.attentionInk} style={styles.bold}>
                {m.addDetails}
              </Text>
            </Text>
          </Pressable>
        )}

        {shown.length === 0 ? (
          <EmptyBlock message={m.app.noneOfType} />
        ) : (
          <>
            {t.earlier.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showEarlier }}
                onPress={() => setShowEarlier((v) => !v)}
                style={styles.earlier}
              >
                <Text variant="ui" color={colors.inkSecondary} style={styles.bold}>
                  {m.earlier(t.earlier.length, t.earlierRows)}
                </Text>
                <View style={showEarlier && { transform: [{ rotate: '180deg' }] }}>
                  <ChevronDownIcon size={18} color={colors.inkSecondary} />
                </View>
              </Pressable>
            )}
            {days.map((d) => {
              const isToday = d.date === today;
              return (
                <View key={d.date ?? 'undated'} style={{ gap: space.s }}>
                  <View style={styles.dayHead}>
                    {isToday && (
                      <View style={[styles.statePill, { backgroundColor: colors.signal }]}>
                        <Text variant="label" color={colors.sign} style={styles.pillText}>
                          {m.today}
                        </Text>
                      </View>
                    )}
                    <Text
                      accessibilityRole="header"
                      color={isToday ? colors.ink : colors.inkSecondary}
                      style={{ fontFamily: font.extrabold, fontSize: text.body }}
                    >
                      {d.date ? dayHeading(d.date, trip.startDate, trip.endDate) : m.noDate}
                    </Text>
                  </View>
                  <View style={[styles.panel, isToday && styles.panelToday]}>
                    {d.rows.map((r, i) => (
                      <BookingLine
                        key={r.key}
                        row={r}
                        first={i === 0}
                        done={t.isDone(r)}
                        next={r.key === t.nextKey}
                        staying={t.isOngoing(r) ? stayingLine(r, today) : null}
                        onOpen={() => open(r.booking, Math.max(0, r.legNo - 1))}
                      />
                    ))}
                  </View>
                  {isToday && alertAfterToday && first && (
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => open(first)}
                      style={[styles.alert, styles.alertCompact]}
                    >
                      <AlertIcon size={18} color={colors.attentionInk} />
                      <Text
                        variant="ui"
                        color={colors.attentionInk}
                        numberOfLines={1}
                        style={[styles.bold, { flex: 1 }]}
                      >
                        {needs.length === 1
                          ? m.needs(first.title, missingList(first.missingFields))
                          : m.needDetails(needs.length)}
                      </Text>
                      <Text variant="ui" color={colors.attentionInk}>
                        →
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </>
        )}
      </>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      {header}
      <NearMissNotice />
      {body}
    </ScrollView>
  );
}

/** The time column's width at 1× text; it grows with the phone's font size (scaledWidth). */
const TIME_COL = 64;

/**
 * One timetable row: the time over the type chip, then the title (a leg's route), when, and meta;
 * the code plate and the provider link under it. The row opens the booking; the code stays
 * selectable on its own.
 */
function BookingLine({
  row: r,
  first,
  done,
  next,
  staying,
  onOpen,
}: {
  row: Row;
  first: boolean;
  done: boolean;
  next: boolean;
  staying: string | null;
  onOpen: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const m = useMessages().bookings;
  const b = r.booking;
  const type = BOOKING_TYPES[b.type];
  const leg = r.leg;
  const needs = b.missingFields.length > 0;
  const cancelled = b.status === 'CANCELLED';
  const time = localTime(r.start);
  const route =
    leg && (leg.fromName || leg.fromCode) && (leg.toName || leg.toCode)
      ? `${leg.fromName ?? leg.fromCode} → ${leg.toName ?? leg.toCode}`
      : null;
  const when = staying
    ? staying
    : needs
      ? m.missing(missingList(b.missingFields))
      : leg
        ? [
            `${localTime(leg.departLocal)}${leg.arriveLocal ? ` – ${localTime(leg.arriveLocal)}${dayShift(leg.departLocal, leg.arriveLocal)}` : ''}`,
            r.legCount > 1 && m.leg(r.legNo, r.legCount),
            b.travellers && m.passengers(b.travellers),
          ]
            .filter(Boolean)
            .join(' · ')
        : bookingWhen(b);
  const files = b.attachments.length;
  // The price belongs to the booking, so a multi-leg trip shows it once, on its first leg.
  const price = r.legNo <= 1 ? bookingPrice(b.price, b.currency) : null;
  const meta = [b.provider, leg?.number, price, files > 0 && m.documents(files)]
    .filter(Boolean)
    .join(' · ');
  const quiet = done || cancelled;
  const title = route ?? b.title;

  return (
    <View style={[styles.row, !first && styles.rowRule]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${done ? m.doneSr : next ? m.nextSr : ''}${type.label}${time ? m.atTime(time) : ''}: ${title}${cancelled ? `, ${m.cancelled}` : ''}. ${when}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.rowMain, pressed && { backgroundColor: colors.bg }]}
      >
        <View style={[styles.timeCol, { width: scaledWidth(TIME_COL, fontScale) }]}>
          <Text
            variant="timetable"
            numberOfLines={1}
            color={done ? colors.inkMuted : next ? colors.accentStrong : colors.ink}
            style={{ fontFamily: font.extrabold }}
          >
            {staying ? m.now : (time ?? '––:––')}
          </Text>
          <View
            style={[
              styles.chip,
              needs ? styles.chipNeeds : done ? styles.chipDone : styles.chipBooked,
            ]}
          >
            <Text
              variant="label"
              color={needs ? colors.attentionInk : done ? colors.inkMuted : colors.accentStrong}
              style={{ fontFamily: font.extrabold }}
            >
              {type.code}
            </Text>
          </View>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={styles.titleLine}>
            <Text variant="strong" color={quiet ? colors.inkMuted : colors.ink}>
              {title}
            </Text>
            {next && (
              <View style={[styles.statePill, { backgroundColor: colors.signal }]}>
                <Text variant="label" color={colors.sign} style={styles.pillText}>
                  {m.next}
                </Text>
              </View>
            )}
            {cancelled && (
              <View style={[styles.statePill, { backgroundColor: colors.surfaceMuted }]}>
                <Text variant="label" color={colors.inkSecondary} style={styles.pillText}>
                  {m.cancelled}
                </Text>
              </View>
            )}
          </View>
          <Text
            variant="ui"
            color={needs ? colors.attentionInk : colors.inkSecondary}
            style={needs && { fontFamily: font.semibold }}
          >
            {when}
          </Text>
          {meta ? (
            <Text variant="meta" color={colors.inkMuted}>
              {meta}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {(b.confirmationCode || b.bookingUrl) && (
        <View style={styles.codeRow}>
          {b.confirmationCode ? <CodePlate code={b.confirmationCode} muted={done} /> : <View />}
          {b.bookingUrl && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={m.openOnSite(title)}
              onPress={() => void Linking.openURL(b.bookingUrl!)}
              style={styles.iconBtn}
            >
              <ExternalIcon size={18} color={colors.inkSecondary} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.l - 4 },
  bold: { fontFamily: font.bold },
  headRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.m,
    rowGap: space.s,
  },
  // never squeezed: when the button doesn't fit beside it, the row wraps (§1.6)
  heading: { flexGrow: 1, flexShrink: 0 },
  headActions: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  iconButton: {
    // the height of the Add booking button beside it (48px on phones)
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  iconButtonPressed: { borderColor: colors.borderInput },
  pillTrack: { marginHorizontal: -space.m, flexGrow: 0 },
  pills: { gap: space.s, paddingHorizontal: space.m },
  pill: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  pillOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s + 4,
    minHeight: TOUCH,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.attention,
    backgroundColor: colors.tintOrange,
  },
  alertCompact: { gap: space.s },
  earlier: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.m - 4,
    paddingHorizontal: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  statePill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { fontFamily: font.extrabold, letterSpacing: 0 },
  panel: {
    overflow: 'hidden',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  panelToday: { borderWidth: 2, borderColor: colors.sign },
  row: { paddingBottom: space.m - 4 },
  rowRule: { borderTopWidth: 1, borderTopColor: colors.border },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.m,
    paddingHorizontal: space.m,
    paddingTop: space.m - 2,
  },
  timeCol: { gap: 6, alignItems: 'flex-start' },
  chip: { borderRadius: radius.chip, paddingHorizontal: 6, paddingVertical: 2 },
  chipBooked: { backgroundColor: colors.accentTint },
  chipDone: { backgroundColor: colors.surfaceMuted },
  chipNeeds: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.attentionInk },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s },
  // Lines up with the title column: past the 64px time column and its gap.
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
    paddingLeft: space.m + 64 + space.m,
    paddingRight: space.s,
    paddingTop: space.s,
  },
  iconBtn: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
});

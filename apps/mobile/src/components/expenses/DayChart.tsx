import { useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { formatMoney } from '../../lib/format';
import { barReads, dayChart, dayReadout, type ChartDays } from '../../lib/shared';
import { colors, font, radius, scale, space, TOUCH } from '../../theme/tokens';
import { Text } from '../Text';
import { useMessages } from '../../lib/language';

/** The parts of a tab's stats the day chart draws, as the API sends them (decimal strings). */
export type DaysFigures = ChartDays;

const PLOT = 128;

/**
 * Spending stats · By day on a phone (rules §2 · 05 · Spending stats, App spending stats): a bar
 * per trip day, the part that counts against the budget solid and the left-out part in the tint on
 * top, and Before / After the trip bars when there's such spending (one taller than the trip days
 * capped, with its amount written). No whole-trip budget line: with a budget, a tick on today's
 * bar marks its share of what's left, named with Left today in the readout's second line. Bars,
 * scale and what each reads are the web's (`dayChart`, `barReads`, `dayReadout`). The bars are
 * radio buttons: the chosen day shows above the chart on two reserved lines (today's to start
 * with), with Back to today beside the label once another day is chosen (it hands focus back to
 * today's bar). Today carries the signal mark; days still to come sit on a dotted baseline, and
 * spending booked for them is outlined. Wider than the card, it scrolls sideways and opens on
 * today (or the last day once the trip is over).
 */
export function DayChart({
  stats,
  currency,
  leftToday = null,
  todayShare = null,
}: {
  stats: DaysFigures;
  currency: string;
  /** The Budget card's Left today, said beside today's amount. */
  leftToday?: string | null;
  /** The Budget card's daily share of what's left, marked on today's bar. */
  todayShare?: string | null;
}) {
  const s = useMessages().expenses.stats;
  const [picked, setPicked] = useState<string | null>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  // Opens on the focus day once both the chart's width and that bar's place are known.
  const width = useRef(0);
  const bar = useRef<{ x: number; w: number } | null>(null);
  const openOnFocus = () => {
    if (!width.current || !bar.current) return;
    const { x, w } = bar.current;
    scroller.current?.scrollTo({ x: Math.max(0, x - width.current / 2 + w / 2), animated: false });
  };
  const model = dayChart(stats, todayShare);
  const { bars, focus, anyLeftOut } = model;
  const hasToday = bars.some((b) => b.today);
  const anyBooked = bars.some((b) => b.future && b.counted + b.leftOut > 0);
  const chosen = bars.find((b) => b.key === (picked ?? focus)) ?? bars[0];
  const readout = chosen ? dayReadout(chosen, currency, leftToday, todayShare) : null;
  // Back to today hands screen-reader focus to today's bar, not the top of the screen.
  const todayBar = useRef<ComponentRef<typeof Pressable>>(null);
  const backToToday = () => {
    setPicked(null);
    if (todayBar.current) AccessibilityInfo.sendAccessibilityEvent(todayBar.current, 'focus');
  };

  return (
    <View style={{ gap: space.s }}>
      {/* Back to today has a fixed place beside the label, so choosing a day never moves the bars. */}
      <View style={styles.labelRow}>
        <Text variant="label" color={colors.inkMuted}>
          {s.byDay.toLocaleUpperCase()}
        </Text>
        {hasToday && picked !== null && picked !== focus && (
          <Pressable
            testID="stats-back-to-today"
            accessibilityRole="button"
            accessibilityLabel={s.backToToday}
            onPress={backToToday}
            hitSlop={8}
            style={styles.back}
          >
            <Text variant="meta" color={colors.accent} style={styles.capped}>
              {s.backToToday}
            </Text>
          </Pressable>
        )}
      </View>
      <View>
        <Text testID="day-readout" variant="ui" style={styles.readout}>
          {readout?.main ?? ''}
        </Text>
        <View style={styles.detailRow}>
          {chosen?.today && model.todayShare !== null && <View style={styles.shareKey} />}
          <Text
            testID="day-readout-detail"
            variant="meta"
            color={colors.inkSecondary}
            style={{ flexShrink: 1 }}
          >
            {readout?.detail ?? ''}
          </Text>
        </View>
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.bars}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
          openOnFocus();
        }}
      >
        {bars.map((b) => {
          const active = b.key === chosen?.key;
          return (
            <Pressable
              key={b.key}
              ref={b.today ? todayBar : undefined}
              testID={`stats-day-${b.key}`}
              accessibilityRole="radio"
              accessibilityLabel={barReads(b, currency, leftToday)}
              accessibilityState={{ checked: active }}
              onPress={() => setPicked(b.key)}
              style={[b.tripDay ? styles.day : styles.outside, active && styles.active]}
              onLayout={
                b.key === focus
                  ? (e) => {
                      const { x, width: w } = e.nativeEvent.layout;
                      bar.current = { x, w };
                      openOnFocus();
                    }
                  : undefined
              }
            >
              {!b.tripDay && (
                // A dotted rule sets Before / After apart from the trip days.
                <View style={[styles.divider, b.key === 'before' ? { right: 0 } : { left: 0 }]} />
              )}
              <View style={[styles.plot, b.future && styles.future]}>
                <View testID="stats-bar" style={[styles.stack, { height: b.height * PLOT }]}>
                  {b.future ? (
                    // Booked ahead: outlined, so it doesn't read as money already spent.
                    b.counted + b.leftOut > 0 && <View style={[styles.booked, { flexGrow: 1 }]} />
                  ) : (
                    <>
                      {b.leftOut > 0 && <View style={[styles.leftOut, { flexGrow: b.leftOut }]} />}
                      {b.counted > 0 && <View style={[styles.counted, { flexGrow: b.counted }]} />}
                    </>
                  )}
                </View>
                {b.today && model.todayShare !== null && (
                  <View
                    testID="today-share"
                    style={[styles.share, { bottom: model.todayShare * PLOT }]}
                  />
                )}
              </View>
              <Text
                variant="meta"
                color={b.today || active ? colors.ink : colors.inkMuted}
                style={[styles.dayLabel, b.today && styles.today]}
              >
                {b.label}
              </Text>
              <View style={[styles.mark, b.today && styles.markToday]} />
              {b.capped && (
                <Text
                  variant="meta"
                  color={colors.ink}
                  numberOfLines={1}
                  style={[styles.dayLabel, styles.capped, styles.cappedAmount]}
                >
                  {formatMoney(b.counted + b.leftOut, currency)}
                </Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.legend}>
        <Key swatch={styles.countedKey} text={s.inBudget} />
        {anyLeftOut && <Key swatch={styles.leftOutKey} text={s.leftOutKey} />}
        {anyBooked && <Key swatch={styles.bookedKey} text={s.bookedLater} />}
      </View>
    </View>
  );
}

function Key({ swatch, text }: { swatch: object; text: string }) {
  return (
    <View style={styles.key}>
      <View style={swatch} />
      <Text variant="meta" color={colors.inkSecondary}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexGrow: 1 },
  // A fixed height, so Back to today (44px tall, pulled into it) never moves the bars.
  labelRow: {
    height: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  readout: { fontFamily: font.semibold },
  detailRow: { minHeight: 20, flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
  back: { minHeight: TOUCH, justifyContent: 'center', marginVertical: -12 },
  booked: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: colors.money,
    borderTopLeftRadius: radius.chip,
    borderTopRightRadius: radius.chip,
  },
  bookedKey: {
    width: 10,
    height: 10,
    borderRadius: radius.chip,
    borderWidth: 2,
    borderColor: colors.money,
    backgroundColor: colors.surface,
  },
  share: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 2,
    borderTopWidth: 2,
    borderColor: colors.ink,
  },
  shareKey: { width: 16, borderTopWidth: 2, borderColor: colors.ink },
  day: {
    flex: 1,
    minWidth: TOUCH,
    alignItems: 'center',
    gap: space.xs,
    paddingTop: space.xs,
    paddingHorizontal: 2,
    borderRadius: radius.control,
  },
  outside: {
    width: TOUCH,
    alignItems: 'center',
    gap: space.xs,
    paddingTop: space.xs,
    borderRadius: radius.control,
  },
  active: { backgroundColor: colors.bg },
  future: { borderBottomWidth: 1, borderStyle: 'dotted', borderColor: colors.inkMuted },
  mark: { width: 16, height: 4, borderRadius: 999, marginTop: -2 },
  markToday: { backgroundColor: colors.signal },
  plot: { height: PLOT, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  divider: {
    position: 'absolute',
    top: space.xs,
    height: PLOT,
    borderLeftWidth: 1,
    borderStyle: 'dotted',
    borderColor: colors.borderInput,
  },
  stack: {
    width: '100%',
    maxWidth: 32,
    borderTopLeftRadius: radius.chip,
    borderTopRightRadius: radius.chip,
    overflow: 'hidden',
  },
  counted: { backgroundColor: colors.money },
  countedKey: { width: 10, height: 10, borderRadius: radius.chip, backgroundColor: colors.money },
  leftOut: {
    backgroundColor: colors.moneyTint,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.money,
    borderTopLeftRadius: radius.chip,
    borderTopRightRadius: radius.chip,
  },
  leftOutKey: {
    width: 10,
    height: 10,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.money,
    backgroundColor: colors.moneyTint,
  },
  dayLabel: { fontSize: scale.label },
  today: { fontFamily: font.bold },
  capped: { fontFamily: font.semibold },
  // Wider than its 44px column, centred under it, so the amount stays on one line.
  cappedAmount: { width: 72, textAlign: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
});

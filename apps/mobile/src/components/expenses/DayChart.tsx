import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { formatMoney, toNumber } from '../../lib/format';
import { barReads, budgetPerDayLine, dayChart, type ChartDays } from '../../lib/shared';
import { colors, font, radius, scale, space, TOUCH } from '../../theme/tokens';
import { Text } from '../Text';

/** The parts of a tab's stats the day chart draws, as the API sends them (decimal strings). */
export type DaysFigures = ChartDays;

const PLOT = 128;

/**
 * Spending stats · By day on a phone (rules §2 · 05 · Spending stats, App spending stats): a bar
 * per trip day, the part that counts against the budget solid and the left-out part in the tint on
 * top, the budget per day as a line over the trip days (never a verdict on a day), and Before / After the trip bars when there's
 * such spending (one taller than the trip days capped, with its amount written). Bars, scale and
 * what each reads are the web's (`dayChart`, `barReads`). The bars are radio buttons: the chosen day's
 * amount shows above the chart (today's to start with), with Back to today once another day is
 * chosen. Today carries the signal mark and, with a budget, a tick at its share of what's left;
 * days still to come sit on a dotted baseline, and spending booked for them is outlined. Wider than the card, it scrolls sideways and opens on today
 * (or the last day once the trip is over).
 */
export function DayChart({
  stats,
  currency,
  mine = false,
  leftToday = null,
  todayShare = null,
}: {
  stats: DaysFigures;
  currency: string;
  mine?: boolean;
  /** The Budget card's Left today, said beside today's amount. */
  leftToday?: string | null;
  /** The Budget card's daily share of what's left, marked on today's bar. */
  todayShare?: string | null;
}) {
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
  const { bars, focus, line, anyLeftOut } = model;
  const hasToday = bars.some((b) => b.today);
  const anyBooked = bars.some((b) => b.future && b.counted + b.leftOut > 0);
  const chosen = bars.find((b) => b.key === (picked ?? focus)) ?? bars[0];

  return (
    <View style={{ gap: space.s }}>
      <Text variant="label" color={colors.inkMuted}>
        BY DAY
      </Text>
      <View style={styles.readoutRow}>
        <Text testID="day-readout" variant="ui" style={styles.readout}>
          {chosen ? barReads(chosen, currency, leftToday) : ''}
        </Text>
        {hasToday && picked !== null && picked !== focus && (
          <Pressable
            testID="stats-back-to-today"
            accessibilityRole="button"
            accessibilityLabel="Back to today"
            onPress={() => setPicked(null)}
            hitSlop={8}
            style={styles.back}
          >
            <Text variant="meta" color={colors.accent} style={styles.capped}>
              Back to today
            </Text>
          </Pressable>
        )}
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
                {/* Over the bars, so where a bar crosses it stays visible. */}
                {b.tripDay && line !== null && (
                  <View style={[styles.line, { bottom: line * PLOT }]} />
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
                <Text variant="meta" color={colors.ink} style={[styles.dayLabel, styles.capped]}>
                  {formatMoney(b.counted + b.leftOut, currency)}
                </Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.legend}>
        {hasToday && <Key swatch={styles.markKey} text="Today" />}
        <Key swatch={styles.countedKey} text="In the budget" />
        {anyLeftOut && <Key swatch={styles.leftOutKey} text="Left out of the budget" />}
        {anyBooked && <Key swatch={styles.bookedKey} text="Booked for later days" />}
        {stats.budgetPerDay !== null && (
          <Key
            swatch={styles.lineKey}
            text={budgetPerDayLine(stats.budgetPerDay, currency, mine)!}
          />
        )}
        {model.todayShare !== null && todayShare !== null && (
          <Key
            swatch={styles.shareKey}
            text={`Today’s share of what’s left: ${formatMoney(toNumber(todayShare), currency)}`}
          />
        )}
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
  readoutRow: {
    minHeight: TOUCH,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.s,
  },
  readout: { fontFamily: font.semibold, flexShrink: 1 },
  back: { minHeight: TOUCH, justifyContent: 'center' },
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
    width: 56,
    alignItems: 'center',
    gap: space.xs,
    paddingTop: space.xs,
    borderRadius: radius.control,
  },
  active: { backgroundColor: colors.bg },
  future: { borderBottomWidth: 1, borderStyle: 'dotted', borderColor: colors.inkMuted },
  mark: { width: 16, height: 4, borderRadius: 999, marginTop: -2 },
  markToday: { backgroundColor: colors.signal },
  markKey: { width: 16, height: 4, borderRadius: 999, backgroundColor: colors.signal },
  plot: { height: PLOT, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  divider: {
    position: 'absolute',
    top: space.xs,
    height: PLOT,
    borderLeftWidth: 1,
    borderStyle: 'dotted',
    borderColor: colors.borderInput,
  },
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.inkSecondary,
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
  lineKey: {
    width: 16,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.inkSecondary,
  },
  dayLabel: { fontSize: scale.label },
  today: { fontFamily: font.bold },
  capped: { fontFamily: font.semibold },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
});

import { useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { formatMoney, toNumber } from '../../lib/format';
import { barReads, dayChart, type ChartDays } from '../../lib/shared';
import { colors, font, radius, scale, space } from '../../theme/tokens';
import { Text } from '../Text';

/** The parts of a tab's stats the day chart draws, as the API sends them (decimal strings). */
export type DaysFigures = ChartDays;

const PLOT = 128;

/**
 * Spending stats · By day on a phone (rules §2 · 05 · Spending stats, App spending stats): a bar
 * per trip day, the part that counts against the budget solid and the left-out part in the tint on
 * top, the budget's per-day line over the trip days, and Before / After the trip bars when there's
 * such spending (one taller than the trip days capped, with its amount written). Bars, scale and
 * what each reads are the web's (`dayChart`, `barReads`). Wider than the card, it scrolls sideways
 * and opens on today (or the last day once the trip is over). Bars aren't buttons.
 */
export function DayChart({ stats, currency }: { stats: DaysFigures; currency: string }) {
  const scroller = useRef<ScrollViewInstance>(null);
  // Opens on the focus day once both the chart's width and that bar's place are known.
  const width = useRef(0);
  const bar = useRef<{ x: number; w: number } | null>(null);
  const openOnFocus = () => {
    if (!width.current || !bar.current) return;
    const { x, w } = bar.current;
    scroller.current?.scrollTo({ x: Math.max(0, x - width.current / 2 + w / 2), animated: false });
  };
  const { bars, focus, line, anyLeftOut } = dayChart(stats);
  const budgetLine =
    stats.budgetPerDay === null ? null : formatMoney(toNumber(stats.budgetPerDay), currency);

  return (
    <View style={{ gap: space.s }}>
      <Text variant="label" color={colors.inkMuted}>
        BY DAY
      </Text>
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
        {bars.map((b) => (
          <View
            key={b.key}
            testID={`stats-day-${b.key}`}
            accessible
            accessibilityLabel={barReads(
              b.today ? { ...b, name: `${b.name}, today` } : b,
              stats.budgetPerDay,
              currency,
            )}
            style={b.tripDay ? styles.day : styles.outside}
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
            <View style={styles.plot}>
              {b.tripDay && line !== null && (
                <View style={[styles.line, { bottom: line * PLOT }]} />
              )}
              <View testID="stats-bar" style={[styles.stack, { height: b.height * PLOT }]}>
                {b.leftOut > 0 && <View style={[styles.leftOut, { flexGrow: b.leftOut }]} />}
                {b.counted > 0 && <View style={[styles.counted, { flexGrow: b.counted }]} />}
              </View>
            </View>
            <Text
              variant="meta"
              color={b.today ? colors.ink : colors.inkMuted}
              style={[styles.dayLabel, b.today && styles.today]}
            >
              {b.label}
            </Text>
            {b.capped && (
              <Text variant="meta" color={colors.ink} style={[styles.dayLabel, styles.capped]}>
                {formatMoney(b.counted + b.leftOut, currency)}
              </Text>
            )}
          </View>
        ))}
      </ScrollView>
      <View style={styles.legend}>
        <Key swatch={styles.countedKey} text="In the budget" />
        {anyLeftOut && <Key swatch={styles.leftOutKey} text="Left out of the budget" />}
        {budgetLine !== null && (
          <Key swatch={styles.lineKey} text={`Budget line: ${budgetLine} a day`} />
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
  bars: { flexGrow: 1, gap: space.xs },
  day: { flex: 1, minWidth: 20, alignItems: 'center', gap: space.xs },
  outside: { width: 56, alignItems: 'center', gap: space.xs },
  plot: { height: PLOT, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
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
  today: { fontFamily: font.bold, textDecorationLine: 'underline' },
  capped: { fontFamily: font.semibold },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
});

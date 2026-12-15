import { useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { formatDay, formatMoney, toNumber } from '../../lib/format';
import { colors, font, radius, space } from '../../theme/tokens';
import { Text } from '../Text';

/** A day's or Before / After's spending as the API sends it (decimal strings). */
export interface DayFigures {
  counted: string;
  leftOut: string;
}
export interface DaysFigures {
  byDay: (DayFigures & { day: string })[];
  before: DayFigures | null;
  after: DayFigures | null;
  budgetPerDay: string | null;
  today: string;
}

interface Bar {
  key: string;
  name: string;
  label: string;
  counted: number;
  leftOut: number;
  tripDay: boolean;
  today: boolean;
}

const PLOT = 128;

/**
 * Spending stats · By day on a phone (rules §2 · 05 · Spending stats, App spending stats): a bar
 * per trip day, the part that counts against the budget solid and the left-out part in the tint on
 * top, the budget's per-day line over the trip days, and Before / After the trip bars when there's
 * such spending. Wider than the card, it scrolls sideways and opens on today (or the last day once
 * the trip is over). Bars aren't buttons; each one reads its figures.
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
  const money = (n: number) => formatMoney(n, currency);
  const line = stats.budgetPerDay === null ? null : toNumber(stats.budgetPerDay);
  const first = stats.byDay[0]?.day ?? '';
  const last = stats.byDay[stats.byDay.length - 1]?.day ?? '';
  const focus = stats.today > last ? last : stats.today < first ? first : stats.today;

  const outside = (key: string, name: string, b: DayFigures | null): Bar[] =>
    b
      ? [
          {
            key,
            name,
            label: name.split(' ')[0]!,
            counted: toNumber(b.counted),
            leftOut: toNumber(b.leftOut),
            tripDay: false,
            today: false,
          },
        ]
      : [];
  const bars: Bar[] = [
    ...outside('before', 'Before the trip', stats.before),
    ...stats.byDay.map((d) => ({
      key: d.day,
      name: formatDay(d.day),
      label: String(Number(d.day.slice(8, 10))),
      counted: toNumber(d.counted),
      leftOut: toNumber(d.leftOut),
      tripDay: true,
      today: d.day === stats.today,
    })),
    ...outside('after', 'After the trip', stats.after),
  ];
  const top = Math.max(1, line ?? 0, ...bars.map((b) => b.counted + b.leftOut));
  const height = (n: number) => (n / top) * PLOT;
  const anyLeftOut = bars.some((b) => b.leftOut > 0);

  const reads = (b: Bar) => {
    const spent = b.counted + b.leftOut;
    const name = b.today ? `${b.name}, today` : b.name;
    if (spent === 0) return `${name}: nothing spent`;
    let text = `${name}: ${money(spent)}`;
    if (b.leftOut > 0) text += `, of which ${money(b.leftOut)} left out of the budget`;
    if (b.tripDay && line !== null && b.counted > line) text += ', over the line';
    return text;
  };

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
            accessibilityLabel={reads(b)}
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
                <View style={[styles.line, { bottom: height(line) }]} />
              )}
              <View style={[styles.stack, { height: height(b.counted + b.leftOut) }]}>
                {b.leftOut > 0 && <View style={[styles.leftOut, { flexGrow: b.leftOut }]} />}
                {b.counted > 0 && <View style={[styles.counted, { flexGrow: b.counted }]} />}
              </View>
            </View>
            <Text
              variant="meta"
              color={b.today ? colors.ink : colors.inkMuted}
              style={b.today ? styles.today : undefined}
            >
              {b.label}
            </Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.legend}>
        <Key swatch={styles.countedKey} text="In the budget" />
        {anyLeftOut && <Key swatch={styles.leftOutKey} text="Left out of the budget" />}
        {line !== null && (
          <Key swatch={styles.lineKey} text={`Budget line: ${money(line)} a day`} />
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
  today: { fontFamily: font.bold, textDecorationLine: 'underline' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
});

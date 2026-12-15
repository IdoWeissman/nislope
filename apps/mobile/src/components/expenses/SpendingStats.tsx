import { Pressable, StyleSheet, View } from 'react-native';
import { formatMoney, toNumber } from '../../lib/format';
import { categoryLabel, inHome, type HomeRate } from '../../lib/shared';
import { useStatsOpen } from '../../lib/statsSection';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { ChevronDownIcon } from '../Icons';
import { DayChart, type DaysFigures } from './DayChart';
import { Text } from '../Text';

/** A tab's stats as the API sends them (`SpendingStats`): decimal strings, never added up here. */
export interface StatsFigures extends DaysFigures {
  total: string;
  byCategory: { category: string; amount: string; percent: number }[];
  /** Average per day so far (counted spending on trip days); null before the trip. */
  averagePerDay: string | null;
}

/**
 * Spending stats (rules §2 · 05 · Spending stats, App Expenses): where the tab's money went.
 * Collapsed it names the top category; open, a bar per category that filters the list below.
 * Open or closed is remembered on this phone; `startOpen` (a link's `?stats=open`) opens it
 * without changing that. Left out when the tab has no spending.
 */
export function SpendingStats({
  stats,
  currency,
  home,
  category,
  onCategory,
  startOpen = false,
}: {
  stats: StatsFigures;
  currency: string;
  home: HomeRate | null;
  /** The list's category filter ('' for all). */
  category: string;
  onCategory: (category: string) => void;
  startOpen?: boolean;
}) {
  const [open, toggle] = useStatsOpen(startOpen);
  const top = stats.byCategory[0];
  if (!top) return null;
  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  const largest = Math.max(1, toNumber(top.amount));
  const totalInHome = inHome(stats.total, home);
  const summary = `Most on ${categoryLabel(top.category)}, ${top.percent}%`;

  return (
    <View style={styles.card}>
      <Pressable
        testID="spending-stats"
        accessibilityRole="button"
        accessibilityLabel={`Spending stats. ${summary}`}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={styles.head}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="title" accessibilityRole="header">
            Spending stats
          </Text>
          <Text variant="meta" color={colors.inkMuted}>
            {summary}
          </Text>
        </View>
        <View style={open ? styles.flipped : undefined}>
          <ChevronDownIcon size={20} color={colors.inkMuted} />
        </View>
      </Pressable>
      {open && (
        <View style={styles.body}>
          <Text variant="meta" color={colors.inkSecondary}>
            {money(stats.total)} in all{totalInHome ? ` · ${totalInHome}` : ''}
          </Text>
          {stats.averagePerDay !== null && (
            <AveragePerDay average={stats.averagePerDay} line={stats.budgetPerDay} money={money} />
          )}
          <Text variant="label" color={colors.inkMuted}>
            BY CATEGORY
          </Text>
          <View>
            {stats.byCategory.map((c) => {
              const active = category === c.category;
              const label = categoryLabel(c.category);
              return (
                <Pressable
                  key={c.category}
                  testID={`stats-category-${c.category}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${label}, ${money(c.amount)}, ${c.percent}% of spending`}
                  accessibilityHint={
                    active ? 'Shows every expense again' : `Shows only ${label} expenses`
                  }
                  accessibilityState={{ selected: active }}
                  onPress={() => onCategory(active ? '' : c.category)}
                  style={[styles.row, active && { backgroundColor: colors.moneyTint }]}
                >
                  <View style={styles.rowText}>
                    <Text
                      variant="ui"
                      numberOfLines={1}
                      style={[{ flex: 1 }, active ? styles.bold : styles.semibold]}
                    >
                      {label}
                    </Text>
                    <Text variant="ui" numberOfLines={1} style={styles.bold}>
                      {money(c.amount)}
                    </Text>
                    <Text variant="meta" color={colors.inkMuted} style={styles.percent}>
                      {c.percent}%
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        { width: `${(toNumber(c.amount) / largest) * 100}%` as const },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Text variant="meta" color={colors.inkMuted}>
            Tap a category to show only its expenses.
          </Text>
          <View testID="spending-by-day" style={{ marginTop: space.s }}>
            <DayChart stats={stats} currency={currency} />
          </View>
        </View>
      )}
    </View>
  );
}

/**
 * Average per day (counted spending on trip days so far), next to the budget line's per-day
 * amount when the tab has a budget. Not shown before the trip (the API sends null then).
 */
function AveragePerDay({
  average,
  line,
  money,
}: {
  average: string;
  line: string | null;
  money: (decimal: string) => string;
}) {
  const cents = (decimal: string) => Math.round(toNumber(decimal) * 100);
  const diff = line === null ? 0 : cents(average) - cents(line);
  const gap = money((Math.abs(diff) / 100).toFixed(2));
  const compare =
    line === null
      ? null
      : diff > 0
        ? `${gap} over the budget’s ${money(line)} a day`
        : diff < 0
          ? `${gap} under the budget’s ${money(line)} a day`
          : `Right on the budget’s ${money(line)} a day`;
  return (
    <View
      testID="stats-average"
      accessible
      accessibilityLabel={`Average per day: ${money(average)}${compare ? `, ${compare}` : ''}`}
      style={styles.average}
    >
      <View style={styles.averageRow}>
        <Text variant="ui" style={[{ flex: 1 }, styles.semibold]}>
          Average per day
        </Text>
        <Text variant="title">{money(average)}</Text>
      </View>
      {compare && (
        <Text variant="meta" color={diff > 0 ? colors.negativeInk : colors.inkSecondary}>
          {compare}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  average: {
    gap: space.xs,
    paddingHorizontal: space.s + 4,
    paddingVertical: space.s,
    borderRadius: radius.control,
    backgroundColor: colors.bg,
  },
  averageRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.s },
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s + 4,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  flipped: { transform: [{ rotate: '180deg' }] },
  body: { gap: space.s, paddingHorizontal: space.m, paddingBottom: space.m },
  row: {
    minHeight: TOUCH,
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.s,
    paddingVertical: space.s - 2,
    marginHorizontal: -space.s,
    borderRadius: radius.control,
  },
  rowText: { flexDirection: 'row', alignItems: 'baseline', gap: space.s },
  percent: { minWidth: 36, textAlign: 'right' },
  track: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  fill: { height: 8, borderRadius: 999, backgroundColor: colors.money },
});
